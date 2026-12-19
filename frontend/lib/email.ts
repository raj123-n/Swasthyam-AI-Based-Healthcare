import nodemailer from 'nodemailer';

interface SendCredentialEmailParams {
  to: string;
  name: string;
  credentialId: string;
  licenseNumber?: string;
}

interface SendPatientOtpParams {
  to: string;
  name?: string;
  otp: string;
  purpose?: 'register' | 'login';
}

export interface EmailDeliveryResult {
  previewUrl?: string;
}

export class EmailConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'EmailConfigError';
  }
}

async function deliverEmail({
  to,
  subject,
  text,
  html,
}: {
  to: string;
  subject: string;
  text: string;
  html: string;
}): Promise<EmailDeliveryResult> {
  const resendApiKey = process.env.RESEND_API_KEY?.trim();
  if (resendApiKey) {
    const from = process.env.EMAIL_FROM?.trim() || 'Swasthyam Healthcare <onboarding@resend.dev>';
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendApiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ from, to: [to], subject, text, html }),
    });

    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      throw new Error(body?.message || 'Failed to send email via Resend');
    }
    return {};
  }

  const rawUser = (process.env.SMTP_USER || process.env.EMAIL_USER)?.trim().replace(/^['"]|['"]$/g, '');
  const rawPass = (process.env.SMTP_PASS || process.env.EMAIL_PASS)?.trim().replace(/^['"]|['"]$/g, '');

  if (rawUser && rawPass) {
    const smtpHost = process.env.SMTP_HOST?.trim() || 'smtp.gmail.com';
    const smtpPort = Number(process.env.SMTP_PORT || 465);
    const smtpUser = rawUser;
    // Gmail App Passwords are often copied with spaces (e.g. "abcd efgh ijkl mnop")
    const smtpPass = smtpHost.includes('gmail') ? rawPass.replace(/\s+/g, '') : rawPass;
    const from = process.env.SMTP_FROM?.trim() || process.env.EMAIL_FROM?.trim() || smtpUser;

    const transporter = nodemailer.createTransport({
      host: smtpHost,
      port: smtpPort,
      secure: smtpPort === 465,
      auth: {
        user: smtpUser,
        pass: smtpPass,
      },
    });

    try {
      await transporter.sendMail({
        from,
        to,
        subject,
        text,
        html,
      });
    } catch (smtpErr: any) {
      const msg = String(smtpErr?.message || '');
      if (smtpErr?.code === 'EAUTH' || msg.includes('535') || msg.includes('BadCredentials')) {
        throw new Error(
          'Gmail rejected SMTP_USER / SMTP_PASS (535 BadCredentials). Regular Gmail passwords do not work—generate a 16-character Google App Password (Google Account → Security → 2-Step Verification → App passwords) and put it in SMTP_PASS.'
        );
      }
      throw smtpErr;
    }
    return {};
  }

  // Dev-only fallback: use Nodemailer's Ethereal sandbox inbox when SMTP/Resend isn't configured locally
  if (process.env.NODE_ENV === 'development') {
    try {
      const testAccount = await nodemailer.createTestAccount();
      const testTransporter = nodemailer.createTransport({
        host: testAccount.smtp.host,
        port: testAccount.smtp.port,
        secure: testAccount.smtp.secure,
        auth: {
          user: testAccount.user,
          pass: testAccount.pass,
        },
      });

      const info = await testTransporter.sendMail({
        from: `"Swasthyam Healthcare (Dev)" <${testAccount.user}>`,
        to,
        subject,
        text,
        html,
      });

      const preview = nodemailer.getTestMessageUrl(info);
      if (preview) {
        console.info(`[Dev Email Preview for ${to}]: ${preview}`);
        return { previewUrl: preview };
      }
    } catch (etherealErr) {
      console.warn('Ethereal dev fallback failed:', etherealErr);
    }
  }

  throw new EmailConfigError(
    'Email delivery is not configured. Set SMTP_USER and SMTP_PASS (e.g. Gmail App Password) or RESEND_API_KEY in .env.local / Vercel Environment Variables.'
  );
}

export async function sendDoctorCredentialEmail({
  to,
  name,
  credentialId,
  licenseNumber,
}: SendCredentialEmailParams): Promise<EmailDeliveryResult> {
  const subject = 'Swasthyam Doctor Account Approved — Your Login Credential ID';
  const text = [
    `Hello Dr. ${name},`,
    '',
    'Your doctor registration on Swasthyam has been approved by the administrator.',
    '',
    `Verified Doctor Credential ID: ${credentialId}`,
    licenseNumber ? `Medical License Number: ${licenseNumber}` : '',
    '',
    'Use your registered email, password, and this Doctor Credential ID on the Doctor Login page to access your dashboard.',
    'Please keep this credential confidential.',
    '',
    'Regards,',
    'Swasthyam Healthcare Team',
  ]
    .filter(Boolean)
    .join('\n');

  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 560px; margin: 0 auto; padding: 24px; border: 1px solid #e5e7eb; border-radius: 10px;">
      <h2 style="color: #166534; margin-top: 0;">Doctor Account Approved</h2>
      <p style="color: #374151;">Hello <strong>Dr. ${name}</strong>,</p>
      <p style="color: #374151;">
        Your doctor registration on <strong>Swasthyam</strong> has been approved. Use the confidential Doctor Credential ID below to sign in to the Doctor Dashboard:
      </p>
      <div style="background: #f0fdf4; border: 1px solid #bbf7d0; border-radius: 8px; padding: 16px; text-align: center; margin: 20px 0;">
        <div style="font-size: 12px; color: #15803d; text-transform: uppercase; letter-spacing: 0.08em;">Verified Doctor Credential ID</div>
        <div style="font-size: 24px; font-weight: bold; font-family: monospace; color: #14532d; margin-top: 6px;">${credentialId}</div>
      </div>
      ${
        licenseNumber
          ? `<p style="font-size: 13px; color: #4b5563;">Verified License Number: <strong>${licenseNumber}</strong></p>`
          : ''
      }
      <p style="font-size: 13px; color: #6b7280;">
        Please keep this credential confidential and do not share it with anyone.
      </p>
    </div>
  `;

  return deliverEmail({ to, subject, text, html });
}

export async function sendPatientOtpEmail({
  to,
  name,
  otp,
  purpose = 'register',
}: SendPatientOtpParams): Promise<EmailDeliveryResult> {
  const actionLabel = purpose === 'login' ? 'Patient Login Verification' : 'First-Time Patient Registration';
  const subject = `Swasthyam ${actionLabel} — Your OTP Code`;
  const greeting = name ? `Hello ${name},` : 'Hello,';

  const text = [
    greeting,
    '',
    `Your 6-digit One-Time Password (OTP) for ${actionLabel.toLowerCase()} is: ${otp}`,
    '',
    'This OTP is valid for 10 minutes. Do not share this code with anyone.',
    '',
    'Regards,',
    'Swasthyam Healthcare Team',
  ].join('\n');

  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 560px; margin: 0 auto; padding: 24px; border: 1px solid #e5e7eb; border-radius: 10px;">
      <h2 style="color: #166534; margin-top: 0;">${actionLabel}</h2>
      <p style="color: #374151;">${greeting}</p>
      <p style="color: #374151;">
        Use the 6-digit One-Time Password (OTP) below to verify your email address on <strong>Swasthyam</strong>:
      </p>
      <div style="background: #f0fdf4; border: 1px solid #bbf7d0; border-radius: 8px; padding: 16px; text-align: center; margin: 20px 0;">
        <div style="font-size: 12px; color: #15803d; text-transform: uppercase; letter-spacing: 0.08em;">Email Verification OTP</div>
        <div style="font-size: 28px; font-weight: bold; font-family: monospace; letter-spacing: 0.2em; color: #14532d; margin-top: 6px;">${otp}</div>
      </div>
      <p style="font-size: 13px; color: #6b7280;">
        This code expires in 10 minutes. If you did not request this OTP, you can safely ignore this email.
      </p>
    </div>
  `;

  return deliverEmail({ to, subject, text, html });
}
