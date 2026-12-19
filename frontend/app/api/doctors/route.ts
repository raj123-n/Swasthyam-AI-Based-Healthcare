import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import connectDB from '@/backend/config/db';
import Doctor from '@/backend/models/Doctor';

function generateDoctorCredential(): string {
  return `DOC-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
}

export async function POST(request: NextRequest) {
  try {
    await connectDB();
    const data = await request.json();

    const uid = String(data?.uid || '').trim();
    const email = String(data?.email || '').trim().toLowerCase();
    const name = String(data?.name || '').trim();
    const licenseNumber = String(data?.licenseNumber || '').trim();
    const specialization = data?.specialization ? String(data.specialization).trim() : null;

    if (!uid || !email || !name || !licenseNumber) {
      return NextResponse.json(
        { error: 'uid, email, name, and licenseNumber are required' },
        { status: 400 }
      );
    }

    if (licenseNumber.length < 4) {
      return NextResponse.json(
        { error: 'Medical license number must be at least 4 characters for verification.' },
        { status: 400 }
      );
    }

    const existingByUid = await Doctor.findOne({ uid }).lean();
    if (existingByUid) {
      return NextResponse.json(existingByUid, { status: 200 });
    }

    const duplicate = await Doctor.findOne({
      $or: [{ email }, { licenseNumber }],
    }).lean();

    if (duplicate) {
      return NextResponse.json(
        { error: 'A doctor account with this email or medical license number already exists.' },
        { status: 409 }
      );
    }

    const verificationCredential = generateDoctorCredential();

    const doctor = await Doctor.create({
      uid,
      email,
      name,
      licenseNumber,
      specialization,
      verificationCredential,
      isVerified: true,
      isApproved: true,
      role: 'doctor',
    });

    return NextResponse.json(doctor, { status: 201 });
  } catch (error) {
    console.error('Doctor POST Error:', error);
    const message = error instanceof Error ? error.message : 'Failed to verify and register doctor';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function GET(request: NextRequest) {
  try {
    await connectDB();
    const { searchParams } = new URL(request.url);
    const uid = searchParams.get('uid')?.trim();
    const email = searchParams.get('email')?.trim().toLowerCase();

    if (!uid && !email) {
      return NextResponse.json({ error: 'uid or email is required' }, { status: 400 });
    }

    const query = uid ? { uid } : { email };
    const doctor = await Doctor.findOne(query).lean();

    if (!doctor) {
      return NextResponse.json({ error: 'Doctor account not found' }, { status: 404 });
    }

    return NextResponse.json(doctor);
  } catch (error) {
    console.error('Doctor GET Error:', error);
    const message = error instanceof Error ? error.message : 'Failed to fetch doctor profile';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
