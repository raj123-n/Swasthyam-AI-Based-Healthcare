import { NextRequest, NextResponse } from 'next/server';
import connectDB from '@/backend/config/db';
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

    const conditions: Record<string, unknown>[] = [];
    if (uid) conditions.push({ uid });
    if (phone) conditions.push({ phone });
    if (email) conditions.push({ email });

    const patient = await Patient.findOne({ $or: conditions }).lean() as {
      isRegistered?: boolean;
    } | null;

    if (!patient || patient.isRegistered === false) {
      return NextResponse.json(
        { registered: false, error: 'Patient account is not registered yet.' },
        { status: 404 }
      );
    }

    return NextResponse.json({ registered: true, patient });
  } catch (error) {
    console.error('Patient GET Error:', error);
    const message = error instanceof Error ? error.message : 'Failed to verify patient registration';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    await connectDB();
    const data = await request.json();

    const uid = String(data?.uid || '').trim();
    const name = String(data?.name || '').trim();
    const phone = normalizePhone(data?.phone);
    const email = data?.email ? String(data.email).trim().toLowerCase() : undefined;
    const village = data?.village ? String(data.village).trim() : '';
    const age = data?.age ? Number(data.age) : null;
    const authMethod =
      data?.authMethod === 'email' || data?.authMethod === 'google' ? data.authMethod : 'phone';

    if (!uid || !name) {
      return NextResponse.json(
        { error: 'uid and full name are required to register.' },
        { status: 400 }
      );
    }

    if (!phone && !email) {
      return NextResponse.json(
        { error: 'A verified phone number or email address is required.' },
        { status: 400 }
      );
    }

    const existingByUid = await Patient.findOne({ uid }).lean();
    if (existingByUid) {
      return NextResponse.json(
        { error: 'This account is already registered. Please log in.' },
        { status: 409 }
      );
    }

    const conflictChecks: Record<string, unknown>[] = [];
    if (phone) conflictChecks.push({ phone });
    if (email) conflictChecks.push({ email });

    if (conflictChecks.length > 0) {
      const duplicate = await Patient.findOne({ $or: conflictChecks }).lean();
      if (duplicate) {
        return NextResponse.json(
          { error: 'A patient account with this phone number or email is already registered.' },
          { status: 409 }
        );
      }
    }

    const patient = await Patient.create({
      uid,
      name,
      ...(phone ? { phone } : {}),
      ...(email ? { email } : {}),
      village,
      age: Number.isFinite(age) ? age : null,
      authMethod,
      isRegistered: true,
      role: 'patient',
    });

    return NextResponse.json({ registered: true, patient }, { status: 201 });
  } catch (error) {
    console.error('Patient POST Error:', error);
    const message = error instanceof Error ? error.message : 'Failed to register patient';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
