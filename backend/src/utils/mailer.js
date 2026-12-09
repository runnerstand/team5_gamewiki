import nodemailer from 'nodemailer';

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

async function sendMail({ to, subject, text, html, consoleLabel }) {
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

    try {
      await transporter.sendMail({
        from: process.env.SMTP_FROM || 'GameVault <no-reply@gamevault.local>',
        to,
        subject,
        text,
        html,
      });
    } catch (err) {
      console.error('[GameVault SMTP Error]', err?.message || err);
      if (
        err?.code === 'EAUTH' ||
        err?.responseCode === 535 ||
        /535|Invalid login|BadCredentials/i.test(String(err?.message || ''))
      ) {
        const friendly = new Error(
          'Email authentication failed. Verify SMTP_USER and use a 16-character Gmail App Password in backend/.env.'
        );
        friendly.statusCode = 502;
        throw friendly;
      }
      const friendly = new Error(
        'Unable to send email right now. Check your SMTP settings and try again.'
      );
      friendly.statusCode = 502;
      throw friendly;
    }

    return { delivery: 'smtp' };
  }

  console.log(`[${consoleLabel}] To: ${to} | Subject: ${subject}`);
  return { delivery: 'console' };
}

export async function sendVerificationCode(email, username, code) {
  const result = await sendMail({
    to: email,
    subject: 'GameVault email verification code',
    text: `Hi ${username},\n\nYour GameVault verification code is: ${code}\n\nThis code expires in 10 minutes.`,
    html: `<p>Hi ${escapeHtml(username)},</p><p>Your GameVault verification code is: <strong>${escapeHtml(code)}</strong></p><p>This code expires in 10 minutes.</p>`,
    consoleLabel: 'GameVault Email Verification',
  });

  if (result.delivery === 'console') {
    console.log(`[GameVault Email Verification] To: ${email} (${username}) | Code: ${code}`);
    return { delivery: 'console', previewCode: code };
  }

  return result;
}

export async function sendGuestTalkOtp(email, guestName, code) {
  const result = await sendMail({
    to: email,
    subject: 'GameVault Article Talk verification code',
    text: `Hi ${guestName},\n\nYour GameVault Article Talk verification code is: ${code}\n\nThis code expires in 10 minutes.`,
    html: `<p>Hi ${escapeHtml(guestName)},</p><p>Your GameVault Article Talk verification code is: <strong>${escapeHtml(code)}</strong></p><p>This code expires in 10 minutes.</p>`,
    consoleLabel: 'GameVault Guest Talk OTP',
  });

  if (result.delivery === 'console') {
    console.log(`[GameVault Guest Talk OTP] To: ${email} (${guestName}) | Code: ${code}`);
    return { delivery: 'console', previewCode: code };
  }

  return result;
}

export async function sendReplyNotificationEmail({
  to,
  recipientName,
  articleTitle,
  articleSlug,
  threadTitle,
  replierName,
  replyBody,
}) {
  const safeRecipient = recipientName || 'there';
  const safeReplier = replierName || 'Someone';
  const safeArticleTitle = articleTitle || 'GameVault Article';
  const safeThreadTitle = threadTitle || 'your thread';
  const talkPath = articleSlug ? `/games/${articleSlug}/talk` : '/discussions';
  const trimmedBody = String(replyBody || '').trim();
  const snippet = trimmedBody.length > 300 ? `${trimmedBody.slice(0, 300)}...` : trimmedBody;

  return sendMail({
    to,
    subject: `New reply to "${safeThreadTitle}" on GameVault`,
    text: `Hi ${safeRecipient},\n\n${safeReplier} posted a new reply to "${safeThreadTitle}" on ${safeArticleTitle} (${talkPath}):\n\n"${snippet}"\n\nVisit ${talkPath} on GameVault to view the full discussion.`,
    html: `<p>Hi ${escapeHtml(safeRecipient)},</p><p><strong>${escapeHtml(safeReplier)}</strong> posted a new reply to <strong>${escapeHtml(safeThreadTitle)}</strong> on ${escapeHtml(safeArticleTitle)} (<code>${escapeHtml(talkPath)}</code>):</p><blockquote>${escapeHtml(snippet)}</blockquote><p>Visit <code>${escapeHtml(talkPath)}</code> on GameVault to view the full discussion.</p>`,
    consoleLabel: 'GameVault Reply Notification',
  });
}
