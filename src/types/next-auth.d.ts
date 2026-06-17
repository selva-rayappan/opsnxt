import { Role } from "@prisma/client";
import type { DefaultSession } from "next-auth";

declare module "next-auth" {
  interface Session {
    user: {
      id: string;
      organisationId: string;
      role: Role;
    } & DefaultSession["user"];
  }
}
