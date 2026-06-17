import type { PasswordPolicy } from "@prisma/client";

export function validatePasswordAgainstPolicy(
  password: string,
  policy: Pick<PasswordPolicy, "minLength" | "requireUppercase" | "requireNumber" | "requireSpecial">,
): string[] {
  const unmet: string[] = [];

  if (password.length < policy.minLength) {
    unmet.push("minLength");
  }
  if (policy.requireUppercase && !/[A-Z]/.test(password)) {
    unmet.push("requireUppercase");
  }
  if (policy.requireNumber && !/[0-9]/.test(password)) {
    unmet.push("requireNumber");
  }
  if (policy.requireSpecial && !/[^A-Za-z0-9]/.test(password)) {
    unmet.push("requireSpecial");
  }

  return unmet;
}
