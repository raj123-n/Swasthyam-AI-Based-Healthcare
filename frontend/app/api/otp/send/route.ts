import { NextRequest, NextResponse } from 'next/server';
import connectDB from '@/backend/config/db';
import Doctor from '@/backend/models/Doctor';
import Patient from '@/backend/models/Patient';
import { EmailConfigError, sendPatientOtpEmail } from '@/lib/email';
import { createEmailOtp } from '@/lib/otp';

export const runtime = 'nodejs';

export async function POST(request: NextRequest) {
  try {
    const data = await request.json();
    const email = String(data?.email || '').trim().toLowerCase();
    const name = data?.name ? String(data.name).trim() : undefined;
    const purpose: 'register' | 'login' = data?.purpose === 'login' ? 'login' : 'register';

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json(
        { error: 'Please enter a valid email address.' },
        { status: 400 }
      );
    }

    try {
      await connectDB();

      const existingDoctor = await Doctor.findOne({ email }).lean();
      if (existingDoctor) {
        return NextResponse.json(
          {
            error:
              'This email is registered as a Doctor account. The same user cannot register or log in as both Doctor and Patient.',
          },
          { status: 409 }
        );
      }

      const existingPatient = await Patient.findOne({ email }).lean();
      if (purpose === 'register' && existingPatient) {
        return NextResponse.json(
          { error: 'This email is already registered as a Patient. Please log in instead.' },
          { status: 409 }
        );
      }
    } catch (dbErr) {
      console.warn('MongoDB check skipped during OTP send:', dbErr);
    }

    const { otp, otpToken, expiresAt } = createEmailOtp(email, purpose);
    const delivery = await sendPatientOtpEmail({ to: email, name, otp, purpose });

    return NextResponse.json({
      sent: true,
      otpToken,
      expiresAt,
      ...(delivery.previewUrl ? { previewUrl: delivery.previewUrl } : {}),
      message: delivery.previewUrl
        ? `Dev mode (no SMTP set): OTP email generated for ${email}.`
        : `A 6-digit OTP has been sent to ${email}.`,
    });
  } catch (error) {
    console.error('Send OTP Error:', error);
    if (error instanceof EmailConfigError) {
      return NextResponse.json({ error: error.message }, { status: 503 });
    }
    const message = error instanceof Error ? error.message : 'Failed to send OTP email';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
