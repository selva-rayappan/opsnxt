import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import Google from "next-auth/providers/google";
import { PrismaAdapter } from "@auth/prisma-adapter";
import { prisma } from "@/lib/db/client";
import { verifyPassword } from "@/lib/auth/password";
import { checkLoginAttempts, recordAttempt } from "@/lib/auth/rate-limit";
import { writeAuditLog } from "@/lib/auth/audit";
import type { NextAuthConfig } from "next-auth";

const config: NextAuthConfig = {
  adapter: PrismaAdapter(prisma),
  session: { strategy: "database" },

  providers: [
    Credentials({
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials, req) {
        const email = typeof credentials?.email === "string" ? credentials.email : "";
        const password = typeof credentials?.password === "string" ? credentials.password : "";

        if (!email || !password) return null;

        const ip =
          (req as Request & { headers?: Headers }).headers?.get("x-forwarded-for") ?? "unknown";

        // Rate limit check
        const rateLimit = await checkLoginAttempts(email, ip);
        if (rateLimit.locked) {
          // Throwing with a code surfaces as an error URL param in NextAuth v5
          throw new Error("ACCOUNT_LOCKED");
        }

        const user = await prisma.user.findUnique({ where: { email: email.toLowerCase() } });

        if (!user || !user.hashedPassword) {
          await recordAttempt(email, ip, false);
          return null;
        }

        const valid = await verifyPassword(password, user.hashedPassword);

        if (!valid) {
          await recordAttempt(email, ip, false);

          // Write audit log for the failure
          await writeAuditLog({
            organisationId: user.organisationId,
            actorUserId: user.id,
            eventType: "LOGIN_FAILURE",
            ipAddress: ip,
          });

          // Check if this failure just triggered a lockout
          const afterRecord = await checkLoginAttempts(email, ip);
          if (afterRecord.locked) {
            await writeAuditLog({
              organisationId: user.organisationId,
              actorUserId: user.id,
              eventType: "ACCOUNT_LOCKED",
              ipAddress: ip,
            });
            throw new Error("ACCOUNT_LOCKED");
          }

          return null;
        }

        await recordAttempt(email, ip, true);
        return user;
      },
    }),

    Google({
      allowDangerousEmailAccountLinking: true,
    }),
  ],

  callbacks: {
    session({ session, user }) {
      if (session.user) {
        session.user.id = user.id;
        const dbUser = user as typeof user & { organisationId: string; role: string };
        (session.user as typeof session.user & { organisationId: string; role: string }).organisationId =
          dbUser.organisationId;
        (session.user as typeof session.user & { role: string }).role = dbUser.role;
      }
      return session;
    },

    async signIn({ user, account }) {
      // Block deactivated users
      if (user?.id) {
        const dbUser = await prisma.user.findUnique({ where: { id: user.id } });
        if (dbUser?.status === "DEACTIVATED") return false;
      }

      // For Google OAuth: if no existing user with this email, block sign-in
      // (user must be invited or have registered first)
      if (account?.provider === "google" && user?.email) {
        const existingUser = await prisma.user.findUnique({ where: { email: user.email } });
        if (!existingUser) return "/register?error=no-account";
      }

      return true;
    },
  },

  events: {
    async signIn({ user }) {
      if (!user?.id) return;
      const dbUser = await prisma.user.findUnique({ where: { id: user.id } });
      if (!dbUser) return;
      await writeAuditLog({
        organisationId: dbUser.organisationId,
        actorUserId: dbUser.id,
        eventType: "LOGIN_SUCCESS",
      });
      await prisma.user.update({
        where: { id: dbUser.id },
        data: { lastLoginAt: new Date() },
      });
    },

    async signOut(message) {
      const sessionToken =
        "token" in message
          ? (message.token as { sessionToken?: string } | null)?.sessionToken
          : null;
      if (!sessionToken) return;
      const session = await prisma.session.findUnique({ where: { sessionToken } });
      if (!session) return;
      const user = await prisma.user.findUnique({ where: { id: session.userId } });
      if (!user) return;
      await writeAuditLog({
        organisationId: user.organisationId,
        actorUserId: user.id,
        eventType: "LOGOUT",
      });
    },
  },

  pages: {
    signIn: "/login",
    error: "/login",
  },
};

export const { handlers, auth, signIn, signOut } = NextAuth(config);
