import crypto from 'crypto';

const OTP_TTL_MS = 10 * 60 * 1000;

function getOtpSecret(): string {
  return (
    process.env.OTP_SECRET?.trim() ||
    process.env.SMTP_PASS?.trim() ||
    process.env.NEXT_PUBLIC_FIREBASE_API_KEY?.trim() ||
    'swasthyam-email-otp-secret'
  );
}

function signPayload(email: string, otp: string, purpose: string, expiresAt: number): string {
  return crypto
    .createHmac('sha256', getOtpSecret())
    .update(`${email.toLowerCase()}|${otp}|${purpose}|${expiresAt}`)
    .digest('hex');
}

export function createEmailOtp(email: string, purpose: 'register' | 'login') {
  const otp = String(crypto.randomInt(100000, 1000000));
  const expiresAt = Date.now() + OTP_TTL_MS;
  const sig = signPayload(email, otp, purpose, expiresAt);
  const otpToken = `${expiresAt}.${sig}`;
  return { otp, otpToken, expiresAt };
}

export function verifyEmailOtp({
  email,
  otp,
  otpToken,
  purpose,
}: {
  email: string;
  otp: string;
  otpToken: string;
  purpose: 'register' | 'login';
}): { valid: boolean; reason?: string } {
  const parts = otpToken.split('.');
  if (parts.length !== 2) {
    return { valid: false, reason: 'Invalid OTP session. Please request a new OTP.' };
  }

  const expiresAt = Number(parts[0]);
  const providedSig = parts[1];

  if (!Number.isFinite(expiresAt) || Date.now() > expiresAt) {
    return { valid: false, reason: 'OTP has expired. Please request a new OTP.' };
  }

  const expectedSig = signPayload(email, otp.trim(), purpose, expiresAt);
  const providedBuf = Buffer.from(providedSig, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');

  if (providedBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(providedBuf, expectedBuf)) {
    return { valid: false, reason: 'Invalid OTP code. Please check your email and try again.' };
  }

  return { valid: true };
}
