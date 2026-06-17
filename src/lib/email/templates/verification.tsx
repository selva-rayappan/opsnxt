interface VerificationEmailProps {
  name: string;
  verificationUrl: string;
}

export function renderVerificationEmail({ name, verificationUrl }: VerificationEmailProps): string {
  return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Verify your OpsNext email</title>
</head>
<body style="font-family: sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
  <h1 style="color: #111;">Welcome to OpsNext, ${name}!</h1>
  <p>Please verify your email address to complete your registration.</p>
  <p>
    <a href="${verificationUrl}"
       style="display:inline-block;padding:12px 24px;background:#0070f3;color:#fff;text-decoration:none;border-radius:6px;">
      Verify Email
    </a>
  </p>
  <p style="color:#666;font-size:14px;">
    This link expires in 7 days. If you didn't create an OpsNext account, you can safely ignore this email.
  </p>
  <p style="color:#666;font-size:12px;">
    Or copy and paste this URL into your browser:<br/>
    <span style="color:#0070f3;">${verificationUrl}</span>
  </p>
</body>
</html>
`.trim();
}
