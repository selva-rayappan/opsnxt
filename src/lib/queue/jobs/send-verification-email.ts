import { resend, FROM_EMAIL } from "@/lib/email/client";
import { renderVerificationEmail } from "@/lib/email/templates/verification";

export interface SendVerificationEmailPayload {
  to: string;
  name: string;
  verificationUrl: string;
}

export const SEND_VERIFICATION_EMAIL_JOB = "send-verification-email";

export async function sendVerificationEmail(payload: SendVerificationEmailPayload): Promise<void> {
  await resend.emails.send({
    from: FROM_EMAIL,
    to: payload.to,
    subject: "Verify your OpsNext email",
    html: renderVerificationEmail({ name: payload.name, verificationUrl: payload.verificationUrl }),
  });
}
