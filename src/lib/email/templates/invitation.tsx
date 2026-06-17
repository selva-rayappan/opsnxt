interface InvitationEmailProps {
  invitedByName: string;
  organisationName: string;
  role: string;
  invitationUrl: string;
}

export function renderInvitationEmail({
  invitedByName,
  organisationName,
  role,
  invitationUrl,
}: InvitationEmailProps): string {
  const roleLabel = role.replace("_", " ").toLowerCase().replace(/^\w/, (c) => c.toUpperCase());

  return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>You've been invited to OpsNext</title>
</head>
<body style="font-family: sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
  <h1 style="color: #111;">You've been invited to join ${organisationName}</h1>
  <p>
    ${invitedByName} has invited you to join <strong>${organisationName}</strong> on OpsNext
    as a <strong>${roleLabel}</strong>.
  </p>
  <p>
    <a href="${invitationUrl}"
       style="display:inline-block;padding:12px 24px;background:#0070f3;color:#fff;text-decoration:none;border-radius:6px;">
      Accept Invitation
    </a>
  </p>
  <p style="color:#666;font-size:14px;">
    This invitation expires in 7 days.
  </p>
  <p style="color:#666;font-size:12px;">
    Or copy and paste this URL into your browser:<br/>
    <span style="color:#0070f3;">${invitationUrl}</span>
  </p>
</body>
</html>
`.trim();
}
