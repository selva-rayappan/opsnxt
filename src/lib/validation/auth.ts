import { z } from "zod";
import { Role } from "@prisma/client";

export const registerSchema = z.object({
  name: z.string().min(1).max(100),
  email: z.string().email(),
  password: z.string().min(8).max(128),
  organisationName: z.string().min(1).max(200),
});

export const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

export const forgotPasswordSchema = z.object({
  email: z.string().email(),
});

export const resetPasswordSchema = z.object({
  token: z.string().min(1),
  newPassword: z.string().min(8).max(128),
});

export const verifyEmailSchema = z.object({
  token: z.string().min(1),
});

const invitableRoles = [Role.ADMIN, Role.MANAGER, Role.SALES_REP] as const;

export const inviteUserSchema = z.object({
  email: z.string().email(),
  role: z.enum(invitableRoles),
});

export const acceptInvitationSchema = z.object({
  token: z.string().min(1),
  name: z.string().min(1).max(100),
  password: z.string().min(8).max(128),
});

export const updatePasswordPolicySchema = z.object({
  minLength: z.number().int().min(8).max(32),
  requireUppercase: z.boolean(),
  requireNumber: z.boolean(),
  requireSpecial: z.boolean(),
});
