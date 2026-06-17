import { resend, FROM_EMAIL } from "@/lib/email/client";
import { renderInvitationEmail } from "@/lib/email/templates/invitation";

export interface SendInvitationEmailPayload {
  to: string;
  invitedByName: string;
  organisationName: string;
  role: string;
  invitationUrl: string;
}

export const SEND_INVITATION_EMAIL_JOB = "send-invitation-email";

export async function sendInvitationEmail(payload: SendInvitationEmailPayload): Promise<void> {
  await resend.emails.send({
    from: FROM_EMAIL,
    to: payload.to,
    subject: `You've been invited to join ${payload.organisationName} on OpsNext`,
    html: renderInvitationEmail({
      invitedByName: payload.invitedByName,
      organisationName: payload.organisationName,
      role: payload.role,
      invitationUrl: payload.invitationUrl,
    }),
  });
}
