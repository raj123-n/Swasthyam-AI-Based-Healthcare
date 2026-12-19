import { NextRequest, NextResponse } from 'next/server';
import connectDB from '@/backend/config/db';
import Doctor from '@/backend/models/Doctor';
import Patient from '@/backend/models/Patient';

interface FirestoreDoctorFields {
  isApproved?: { booleanValue?: boolean };
  isVerified?: { booleanValue?: boolean };
  role?: { stringValue?: string };
  verificationCredential?: { stringValue?: string };
  name?: { stringValue?: string };
  email?: { stringValue?: string };
  licenseNumber?: { stringValue?: string };
  specialization?: { stringValue?: string; nullValue?: null };
}

export async function POST(request: NextRequest) {
  try {
    const data = await request.json();

    const uid = String(data?.uid || '').trim();
    const email = String(data?.email || '').trim().toLowerCase();
    const credentialId = String(data?.credentialId || '').trim().toUpperCase();
    const idToken = String(data?.idToken || '').trim();

    if (!uid || !credentialId || !idToken) {
      return NextResponse.json(
        { error: 'Doctor UID, Firebase ID token, and Doctor Credential ID are required.' },
        { status: 400 }
      );
    }

    const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID?.trim();
    if (!projectId) {
      return NextResponse.json(
        { error: 'Firebase project configuration (NEXT_PUBLIC_FIREBASE_PROJECT_ID) is missing.' },
        { status: 500 }
      );
    }

    // Block if the same UID exists as a Patient in Firestore
    const patientFsUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      projectId
    )}/databases/(default)/documents/patients/${encodeURIComponent(uid)}`;
    const patientFsRes = await fetch(patientFsUrl, {
      headers: { Authorization: `Bearer ${idToken}` },
      cache: 'no-store',
    });
    if (patientFsRes.ok) {
      return NextResponse.json(
        {
          error:
            'This account is registered as a Patient. The same user cannot log in to both Patient and Doctor portals.',
        },
        { status: 403 }
      );
    }

    // Authoritative check against Firebase Firestore using the authenticated doctor's ID token
    const firestoreUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      projectId
    )}/databases/(default)/documents/doctors/${encodeURIComponent(uid)}`;

    const fsRes = await fetch(firestoreUrl, {
      headers: {
        Authorization: `Bearer ${idToken}`,
      },
      cache: 'no-store',
    });

    if (fsRes.status === 404) {
      return NextResponse.json(
        { error: 'Doctor registration record not found in Firebase Firestore.' },
        { status: 404 }
      );
    }

    if (!fsRes.ok) {
      const errBody = await fsRes.json().catch(() => ({}));
      const fsMsg = errBody?.error?.message || 'Unable to verify doctor approval status in Firebase.';
      return NextResponse.json({ error: fsMsg }, { status: 403 });
    }

    const fsDoc = await fsRes.json();
    const fields: FirestoreDoctorFields = fsDoc?.fields || {};

    const fsApproved = fields.isApproved?.booleanValue === true;
    const fsRole = fields.role?.stringValue || 'doctor';
    const fsCredential = (fields.verificationCredential?.stringValue || '').trim().toUpperCase();

    if (fsRole !== 'doctor') {
      return NextResponse.json(
        { error: 'Unauthorized access. This portal is for doctors only.' },
        { status: 403 }
      );
    }

    if (!fsApproved) {
      return NextResponse.json(
        {
          error:
            'Your doctor account is pending administrator approval in Firebase. Please wait for approval before signing in.',
        },
        { status: 403 }
      );
    }

    if (!fsCredential || fsCredential !== credentialId) {
      return NextResponse.json(
        {
          error:
            'Invalid Doctor Credential ID. Please enter the exact credential assigned in your approved Firebase profile.',
        },
        { status: 401 }
      );
    }

    const doctorPayload = {
      uid,
      email: (fields.email?.stringValue || email).toLowerCase(),
      name: fields.name?.stringValue || 'Doctor',
      licenseNumber: fields.licenseNumber?.stringValue || 'VERIFIED',
      specialization: fields.specialization?.stringValue || null,
      verificationCredential: fsCredential,
      isApproved: true,
      isVerified: true,
      role: 'doctor',
    };

    // Best-effort sync to MongoDB if configured/running (also enforce Patient exclusion)
    try {
      await connectDB();
      const existingPatient = await Patient.findOne({
        $or: [{ uid }, { email: doctorPayload.email }],
      }).lean();
      if (existingPatient) {
        return NextResponse.json(
          {
            error:
              'This email/account is registered as a Patient. The same user cannot log in to both Patient and Doctor portals.',
          },
          { status: 403 }
        );
      }

      await Doctor.findOneAndUpdate(
        { uid },
        { $set: doctorPayload },
        { upsert: true, new: true }
      ).lean();
    } catch (dbError) {
      console.warn('MongoDB sync skipped during doctor verify:', dbError);
    }

    return NextResponse.json({
      verified: true,
      doctor: doctorPayload,
    });
  } catch (error) {
    console.error('Doctor Verify Error:', error);
    const message = error instanceof Error ? error.message : 'Failed to verify doctor approval';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
