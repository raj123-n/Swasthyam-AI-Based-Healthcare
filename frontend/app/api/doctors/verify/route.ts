import { NextRequest, NextResponse } from 'next/server';
import connectDB from '@/backend/config/db';
import Doctor from '@/backend/models/Doctor';

export async function POST(request: NextRequest) {
  try {
    await connectDB();
    const data = await request.json();

    const uid = String(data?.uid || '').trim();
    const email = String(data?.email || '').trim().toLowerCase();
    const credentialId = String(data?.credentialId || '').trim().toUpperCase();

    if ((!uid && !email) || !credentialId) {
      return NextResponse.json(
        { error: 'Doctor credential ID and account identifier are required.' },
        { status: 400 }
      );
    }

    const doctor = await Doctor.findOne(uid ? { uid } : { email }).lean() as {
      uid: string;
      email: string;
      name: string;
      licenseNumber: string;
      specialization?: string | null;
      verificationCredential: string;
      isVerified?: boolean;
      isApproved?: boolean;
      role?: string;
    } | null;

    if (!doctor) {
      return NextResponse.json(
        { error: 'Doctor profile not found in backend. Please register on Doctor Sign Up first.' },
        { status: 404 }
      );
    }

    if (doctor.role !== 'doctor' || doctor.isVerified === false || doctor.isApproved === false) {
      return NextResponse.json(
        { error: 'Doctor account is not verified by the backend yet.' },
        { status: 403 }
      );
    }

    if (doctor.verificationCredential?.toUpperCase() !== credentialId) {
      return NextResponse.json(
        { error: 'Invalid Doctor Credential ID. Please enter the credential issued during registration.' },
        { status: 401 }
      );
    }

    return NextResponse.json({
      verified: true,
      doctor: {
        uid: doctor.uid,
        email: doctor.email,
        name: doctor.name,
        licenseNumber: doctor.licenseNumber,
        specialization: doctor.specialization || null,
        verificationCredential: doctor.verificationCredential,
        isVerified: doctor.isVerified,
        role: doctor.role,
      },
    });
  } catch (error) {
    console.error('Doctor Verify Error:', error);
    const message = error instanceof Error ? error.message : 'Failed to verify doctor credential';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
