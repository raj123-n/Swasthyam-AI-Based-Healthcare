import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import connectDB from '@/backend/config/db';
import Doctor from '@/backend/models/Doctor';
import Patient from '@/backend/models/Patient';

function generateDoctorCredential(): string {
  return `DOC-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
}

export async function POST(request: NextRequest) {
  try {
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
        { error: 'Medical license number must be at least 4 characters.' },
        { status: 400 }
      );
    }

    const verificationCredential = generateDoctorCredential();

    try {
      await connectDB();

      const existingPatient = await Patient.findOne({
        $or: [{ uid }, { email }],
      }).lean();
      if (existingPatient) {
        return NextResponse.json(
          {
            error:
              'This email/account is registered as a Patient. The same user cannot register as both Patient and Doctor.',
          },
          { status: 409 }
        );
      }

      const existingByUid = await Doctor.findOne({ uid }).lean();
      if (existingByUid) {
        return NextResponse.json(
          { error: 'This doctor account is already registered and awaiting verification.' },
          { status: 409 }
        );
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

      const doctor = await Doctor.create({
        uid,
        email,
        name,
        licenseNumber,
        specialization,
        verificationCredential,
        isVerified: false,
        isApproved: false,
        role: 'doctor',
      });

      return NextResponse.json(
        {
          uid: doctor.uid,
          email: doctor.email,
          name: doctor.name,
          licenseNumber: doctor.licenseNumber,
          specialization: doctor.specialization,
          verificationCredential: doctor.verificationCredential,
          isVerified: doctor.isVerified,
          isApproved: doctor.isApproved,
          role: doctor.role,
        },
        { status: 201 }
      );
    } catch (dbError) {
      console.warn('MongoDB unavailable during doctor signup, proceeding with Firestore:', dbError);
      return NextResponse.json(
        {
          uid,
          email,
          name,
          licenseNumber,
          specialization,
          verificationCredential,
          isVerified: false,
          isApproved: false,
          role: 'doctor',
        },
        { status: 201 }
      );
    }
  } catch (error) {
    console.error('Doctor POST Error:', error);
    const message = error instanceof Error ? error.message : 'Failed to register doctor';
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
    const doctor = await Doctor.findOne(query).lean() as {
      uid: string;
      email: string;
      name: string;
      licenseNumber: string;
      specialization?: string | null;
      verificationCredential?: string;
      isVerified?: boolean;
      isApproved?: boolean;
      role?: string;
    } | null;

    if (!doctor) {
      return NextResponse.json({ error: 'Doctor account not found' }, { status: 404 });
    }

    const approved = doctor.isApproved === true && doctor.isVerified === true;

    return NextResponse.json({
      uid: doctor.uid,
      email: doctor.email,
      name: doctor.name,
      licenseNumber: doctor.licenseNumber,
      specialization: doctor.specialization || null,
      isVerified: Boolean(doctor.isVerified),
      isApproved: Boolean(doctor.isApproved),
      role: doctor.role || 'doctor',
      ...(approved ? { verificationCredential: doctor.verificationCredential } : {}),
    });
  } catch (error) {
    console.error('Doctor GET Error:', error);
    const message = error instanceof Error ? error.message : 'Failed to fetch doctor profile';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  try {
    await connectDB();
    const { searchParams } = new URL(request.url);
    const uid = searchParams.get('uid')?.trim();

    if (!uid) {
      return NextResponse.json({ error: 'uid is required' }, { status: 400 });
    }

    await Doctor.deleteOne({ uid, isApproved: false });
    return NextResponse.json({ deleted: true });
  } catch (error) {
    console.warn('Doctor DELETE cleanup skipped:', error);
    return NextResponse.json({ deleted: false });
  }
}
