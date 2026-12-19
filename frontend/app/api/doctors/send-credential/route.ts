import { NextRequest, NextResponse } from 'next/server';
import { EmailConfigError, sendDoctorCredentialEmail } from '@/lib/email';

export const runtime = 'nodejs';

interface FirestoreDoctorFields {
  isApproved?: { booleanValue?: boolean };
  role?: { stringValue?: string };
  verificationCredential?: { stringValue?: string };
  name?: { stringValue?: string };
  email?: { stringValue?: string };
  licenseNumber?: { stringValue?: string };
}

export async function POST(request: NextRequest) {
  try {
    const data = await request.json();
    const uid = String(data?.uid || '').trim();
    const idToken = String(data?.idToken || '').trim();

    if (!uid || !idToken) {
      return NextResponse.json(
        { error: 'Doctor UID and Firebase ID token are required.' },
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
      return NextResponse.json(
        { error: errBody?.error?.message || 'Unable to read doctor approval status from Firebase.' },
        { status: 403 }
      );
    }

    const fsDoc = await fsRes.json();
    const fields: FirestoreDoctorFields = fsDoc?.fields || {};

    const isApproved = fields.isApproved?.booleanValue === true;
    const role = fields.role?.stringValue || 'doctor';
    const credentialId = (fields.verificationCredential?.stringValue || '').trim().toUpperCase();
    const email = (fields.email?.stringValue || '').trim();
    const name = (fields.name?.stringValue || 'Doctor').trim();
    const licenseNumber = fields.licenseNumber?.stringValue?.trim();

    if (role !== 'doctor') {
      return NextResponse.json({ error: 'Unauthorized doctor account.' }, { status: 403 });
    }

    if (!isApproved) {
      return NextResponse.json(
        {
          error:
            'Your doctor account is still pending administrator approval in Firebase. Approval is required before your credential can be emailed.',
        },
        { status: 403 }
      );
    }

    if (!credentialId || !email) {
      return NextResponse.json(
        { error: 'Doctor credential or registered email is missing from your Firebase profile.' },
        { status: 400 }
      );
    }

    const delivery = await sendDoctorCredentialEmail({
      to: email,
      name,
      credentialId,
      licenseNumber,
    });

    return NextResponse.json({
      sent: true,
      email,
      ...(delivery.previewUrl ? { previewUrl: delivery.previewUrl } : {}),
      message: delivery.previewUrl
        ? `Dev mode (no SMTP set): Credential email generated for ${email}.`
        : `Your Doctor Credential ID has been sent to ${email}.`,
    });
  } catch (error) {
    console.error('Send Credential Email Error:', error);
    if (error instanceof EmailConfigError) {
      return NextResponse.json({ error: error.message }, { status: 503 });
    }
    const message = error instanceof Error ? error.message : 'Failed to send credential email';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
