import nodemailer from 'nodemailer';

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export async function sendVerificationCode(email, username, code) {
  const host = String(process.env.SMTP_HOST || '').trim();
  const user = String(process.env.SMTP_USER || '').trim();
  const pass = String(process.env.SMTP_PASS || '');

  if (host && user && pass) {
    const port = Number(process.env.SMTP_PORT || 587);
    const transporter = nodemailer.createTransport({
      host,
      port,
      secure: Number(process.env.SMTP_PORT) === 465,
      auth: {
        user,
        pass,
      },
    });

    await transporter.sendMail({
      from: process.env.SMTP_FROM || 'GameVault <no-reply@gamevault.local>',
      to: email,
      subject: 'GameVault email verification code',
      text: `Hi ${username},\n\nYour GameVault verification code is: ${code}\n\nThis code expires in 10 minutes.`,
      html: `<p>Hi ${escapeHtml(username)},</p><p>Your GameVault verification code is: <strong>${escapeHtml(code)}</strong></p><p>This code expires in 10 minutes.</p>`,
    });

    return { delivery: 'smtp' };
  }

  console.log(`[GameVault Email Verification] To: ${email} (${username}) | Code: ${code}`);
  return { delivery: 'console', previewCode: code };
}
