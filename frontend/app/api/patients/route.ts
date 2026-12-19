import { NextRequest, NextResponse } from 'next/server';
import connectDB from '@/backend/config/db';
import Doctor from '@/backend/models/Doctor';
import Patient from '@/backend/models/Patient';

function normalizePhone(phone?: string | null): string | undefined {
  if (!phone) return undefined;
  const cleaned = phone.replace(/[\s()-]/g, '');
  if (!cleaned) return undefined;
  if (cleaned.startsWith('+')) return cleaned;
  if (/^\d{10}$/.test(cleaned)) return `+91${cleaned}`;
  return `+${cleaned}`;
}

export async function GET(request: NextRequest) {
  try {
    await connectDB();
    const { searchParams } = new URL(request.url);
    const uid = searchParams.get('uid')?.trim();
    const phone = normalizePhone(searchParams.get('phone'));
    const email = searchParams.get('email')?.trim().toLowerCase();

    if (!uid && !phone && !email) {
      return NextResponse.json(
        { error: 'uid, phone, or email is required' },
        { status: 400 }
      );
    }

    const doctorChecks: Record<string, unknown>[] = [];
    if (uid) doctorChecks.push({ uid });
    if (email) doctorChecks.push({ email });

    if (doctorChecks.length > 0) {
      const doctor = await Doctor.findOne({ $or: doctorChecks }).lean();
      if (doctor) {
        return NextResponse.json(
          {
            registered: false,
            isDoctor: true,
            error:
              'This account is registered as a Doctor. The same user cannot log in to both Doctor and Patient portals.',
          },
          { status: 403 }
        );
      }
    }

    const conditions: Record<string, unknown>[] = [];
    if (uid) conditions.push({ uid });
    if (phone) conditions.push({ phone });
    if (email) conditions.push({ email });

    const patient = await Patient.findOne({ $or: conditions }).lean() as {
      isRegistered?: boolean;
      otpVerified?: boolean;
    } | null;

    if (!patient || patient.isRegistered === false) {
      return NextResponse.json(
        { registered: false, error: 'Patient account is not registered yet.' },
        { status: 404 }
      );
    }

    return NextResponse.json({ registered: true, patient });
  } catch (error) {
    console.warn('Patient GET Error:', error);
    const message = error instanceof Error ? error.message : 'Failed to verify patient registration';
    return NextResponse.json({ error: message }, { status: 503 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const data = await request.json();

    const uid = String(data?.uid || '').trim();
    const name = String(data?.name || '').trim();
    const phone = normalizePhone(data?.phone);
    const email = data?.email ? String(data.email).trim().toLowerCase() : '';
    const village = data?.village ? String(data.village).trim() : '';
    const age = data?.age ? Number(data.age) : null;
    const otpVerified = Boolean(data?.otpVerified);
    const authMethod =
      data?.authMethod === 'email' || data?.authMethod === 'google' ? data.authMethod : 'email-otp';

    if (!uid || !name || !email) {
      return NextResponse.json(
        { error: 'uid, full name, and email are required to register.' },
        { status: 400 }
      );
    }

    try {
      await connectDB();

      const existingDoctor = await Doctor.findOne({
        $or: [{ uid }, { email }],
      }).lean();

      if (existingDoctor) {
        return NextResponse.json(
          {
            error:
              'This email/account is registered as a Doctor. The same user cannot register as both Doctor and Patient.',
          },
          { status: 409 }
        );
      }

      const existingByUid = await Patient.findOne({ uid }).lean();
      if (existingByUid) {
        return NextResponse.json(
          { error: 'This account is already registered. Please log in.' },
          { status: 409 }
        );
      }

      const conflictChecks: Record<string, unknown>[] = [{ email }];
      if (phone) conflictChecks.push({ phone });

      const duplicate = await Patient.findOne({ $or: conflictChecks }).lean();
      if (duplicate) {
        return NextResponse.json(
          { error: 'A patient account with this email or phone number is already registered.' },
          { status: 409 }
        );
      }

      const patient = await Patient.create({
        uid,
        name,
        ...(phone ? { phone } : {}),
        email,
        village,
        age: Number.isFinite(age) ? age : null,
        authMethod,
        otpVerified,
        isRegistered: true,
        role: 'patient',
      });

      return NextResponse.json({ registered: true, patient }, { status: 201 });
    } catch (dbErr) {
      console.warn('MongoDB unavailable during patient POST, continuing with Firestore:', dbErr);
      return NextResponse.json(
        {
          registered: true,
          patient: {
            uid,
            name,
            ...(phone ? { phone } : {}),
            email,
            village,
            age: Number.isFinite(age) ? age : null,
            authMethod,
            otpVerified,
            isRegistered: true,
            role: 'patient',
          },
        },
        { status: 201 }
      );
    }
  } catch (error) {
    console.error('Patient POST Error:', error);
    const message = error instanceof Error ? error.message : 'Failed to register patient';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const data = await request.json();
    const uid = String(data?.uid || '').trim();
    if (!uid) {
      return NextResponse.json({ error: 'uid is required' }, { status: 400 });
    }

    try {
      await connectDB();
      const updated = await Patient.findOneAndUpdate(
        { uid },
        { $set: { otpVerified: true } },
        { new: true }
      ).lean();
      return NextResponse.json({ updated: Boolean(updated), patient: updated });
    } catch (dbErr) {
      console.warn('MongoDB unavailable during patient PATCH:', dbErr);
      return NextResponse.json({ updated: false });
    }
  } catch (error) {
    console.error('Patient PATCH Error:', error);
    return NextResponse.json({ error: 'Failed to update patient' }, { status: 500 });
  }
}
