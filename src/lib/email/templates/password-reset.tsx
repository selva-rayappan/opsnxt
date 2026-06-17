interface PasswordResetEmailProps {
  name: string;
  resetUrl: string;
}

export function renderPasswordResetEmail({ name, resetUrl }: PasswordResetEmailProps): string {
  return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Reset your OpsNext password</title>
</head>
<body style="font-family: sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
  <h1 style="color: #111;">Reset your password, ${name}</h1>
  <p>We received a request to reset your OpsNext password.</p>
  <p>
    <a href="${resetUrl}"
       style="display:inline-block;padding:12px 24px;background:#0070f3;color:#fff;text-decoration:none;border-radius:6px;">
      Reset Password
    </a>
  </p>
  <p style="color:#666;font-size:14px;">
    This link expires in 60 minutes. If you didn't request a password reset, you can safely ignore this email.
  </p>
  <p style="color:#666;font-size:12px;">
    Or copy and paste this URL into your browser:<br/>
    <span style="color:#0070f3;">${resetUrl}</span>
  </p>
</body>
</html>
`.trim();
}
