import { Role } from "@prisma/client";

export interface RegisterInput {
  name: string;
  email: string;
  password: string;
  organisationName: string;
}

export interface LoginInput {
  email: string;
  password: string;
}

export interface ForgotPasswordInput {
  email: string;
}

export interface ResetPasswordInput {
  token: string;
  newPassword: string;
}

export interface VerifyEmailInput {
  token: string;
}

export interface InviteUserInput {
  email: string;
  role: Exclude<Role, "OWNER">;
}

export interface AcceptInvitationInput {
  token: string;
  name: string;
  password: string;
}

export interface UpdatePasswordPolicyInput {
  minLength: number;
  requireUppercase: boolean;
  requireNumber: boolean;
  requireSpecial: boolean;
}

export interface PasswordPolicyResponse {
  minLength: number;
  requireUppercase: boolean;
  requireNumber: boolean;
  requireSpecial: boolean;
  updatedAt: string;
}

export interface ApiError {
  error: string;
  unmet?: string[];
}
