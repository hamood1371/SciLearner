import { Resend } from "resend";

// Resend integration — credentials fetched via Replit Connectors (never cached)
async function getResendClient() {
  const hostname = process.env.REPLIT_CONNECTORS_HOSTNAME;
  const xReplitToken = process.env.REPL_IDENTITY
    ? "repl " + process.env.REPL_IDENTITY
    : process.env.WEB_REPL_RENEWAL
    ? "depl " + process.env.WEB_REPL_RENEWAL
    : null;

  if (!hostname || !xReplitToken) {
    throw new Error("Resend connector not available");
  }

  const data = await fetch(
    `https://${hostname}/api/v2/connection?include_secrets=true&connector_names=resend`,
    {
      headers: {
        Accept: "application/json",
        "X-Replit-Token": xReplitToken,
      },
    }
  ).then((r) => r.json());

  const settings = data.items?.[0]?.settings;
  if (!settings?.api_key) throw new Error("Resend not connected");

  return {
    client: new Resend(settings.api_key),
    fromEmail: settings.from_email || "noreply@scilearn.app",
  };
}

export async function sendPasswordResetEmail(opts: {
  to: string;
  username: string;
  resetUrl: string;
}) {
  const { client, fromEmail } = await getResendClient();

  const { error } = await client.emails.send({
    from: `SciLearn <${fromEmail}>`,
    to: opts.to,
    subject: "Reset your SciLearn password",
    html: `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Reset your password</title>
</head>
<body style="margin:0;padding:0;background-color:#0a0d1a;font-family:'Outfit','Inter',sans-serif;color:#e2e8f0;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background-color:#0a0d1a;padding:40px 20px;">
    <tr>
      <td align="center">
        <table width="560" cellpadding="0" cellspacing="0" style="max-width:560px;width:100%;">
          <!-- Logo -->
          <tr>
            <td align="center" style="padding-bottom:32px;">
              <div style="display:inline-flex;align-items:center;gap:10px;">
                <div style="width:44px;height:44px;border-radius:12px;background:linear-gradient(135deg,#00e5ff,#9d4edd);display:inline-flex;align-items:center;justify-content:center;">
                  <span style="font-size:20px;">⚗️</span>
                </div>
                <span style="font-size:24px;font-weight:700;background:linear-gradient(90deg,#00e5ff,#9d4edd);-webkit-background-clip:text;-webkit-text-fill-color:transparent;">SciLearn</span>
              </div>
            </td>
          </tr>
          <!-- Card -->
          <tr>
            <td style="background-color:#0f1527;border:1px solid #1e2d4a;border-radius:20px;padding:40px 36px;">
              <h1 style="margin:0 0 12px;font-size:26px;font-weight:700;color:#ffffff;text-align:center;">
                Password Reset Request
              </h1>
              <p style="margin:0 0 8px;color:#94a3b8;text-align:center;font-size:15px;">
                Hey <strong style="color:#e2e8f0;">${opts.username}</strong>,
              </p>
              <p style="margin:0 0 32px;color:#94a3b8;text-align:center;font-size:15px;line-height:1.6;">
                We received a request to reset your SciLearn password. Click the button below — this link expires in <strong style="color:#e2e8f0;">1 hour</strong>.
              </p>

              <div style="text-align:center;margin-bottom:32px;">
                <a href="${opts.resetUrl}" style="display:inline-block;background:linear-gradient(135deg,#00e5ff,#7c3aed);color:#0a0d1a;font-weight:700;font-size:16px;padding:14px 36px;border-radius:12px;text-decoration:none;letter-spacing:0.02em;">
                  Reset My Password
                </a>
              </div>

              <div style="background-color:#1a2240;border:1px solid #243156;border-radius:12px;padding:16px 20px;margin-bottom:28px;">
                <p style="margin:0 0 6px;font-size:12px;font-weight:700;color:#64748b;text-transform:uppercase;letter-spacing:0.05em;">Or paste this link in your browser:</p>
                <p style="margin:0;font-size:13px;color:#7dd3fc;word-break:break-all;font-family:monospace;">${opts.resetUrl}</p>
              </div>

              <p style="margin:0;color:#64748b;text-align:center;font-size:13px;line-height:1.6;">
                If you didn't request a password reset, you can safely ignore this email.<br/>
                Your password will <strong>not</strong> change unless you click the link above.
              </p>
            </td>
          </tr>
          <!-- Footer -->
          <tr>
            <td style="padding-top:24px;text-align:center;">
              <p style="margin:0;color:#475569;font-size:12px;">
                © 2025 SciLearn · The Science Learning Arena
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
    `,
  });

  if (error) {
    throw new Error(`Resend error: ${error.message}`);
  }
}
