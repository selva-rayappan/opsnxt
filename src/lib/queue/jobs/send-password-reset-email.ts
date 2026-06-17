import { resend, FROM_EMAIL } from "@/lib/email/client";
import { renderPasswordResetEmail } from "@/lib/email/templates/password-reset";

export interface SendPasswordResetEmailPayload {
  to: string;
  name: string;
  resetUrl: string;
}

export const SEND_PASSWORD_RESET_EMAIL_JOB = "send-password-reset-email";

export async function sendPasswordResetEmail(payload: SendPasswordResetEmailPayload): Promise<void> {
  await resend.emails.send({
    from: FROM_EMAIL,
    to: payload.to,
    subject: "Reset your OpsNext password",
    html: renderPasswordResetEmail({ name: payload.name, resetUrl: payload.resetUrl }),
  });
}
