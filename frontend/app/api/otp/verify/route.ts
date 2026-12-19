import { NextRequest, NextResponse } from 'next/server';
import { verifyEmailOtp } from '@/lib/otp';

export const runtime = 'nodejs';

export async function POST(request: NextRequest) {
  try {
    const data = await request.json();
    const email = String(data?.email || '').trim().toLowerCase();
    const otp = String(data?.otp || '').trim();
    const otpToken = String(data?.otpToken || '').trim();
    const purpose: 'register' | 'login' = data?.purpose === 'login' ? 'login' : 'register';

    if (!email || !otp || !otpToken) {
      return NextResponse.json(
        { error: 'Email, OTP code, and OTP session token are required.' },
        { status: 400 }
      );
    }

    const result = verifyEmailOtp({ email, otp, otpToken, purpose });
    if (!result.valid) {
      return NextResponse.json({ verified: false, error: result.reason }, { status: 401 });
    }

    return NextResponse.json({ verified: true });
  } catch (error) {
    console.error('Verify OTP Error:', error);
    return NextResponse.json(
      { verified: false, error: 'Failed to verify OTP.' },
      { status: 500 }
    );
  }
}
