import { db } from '@/app/config/firebase';
import { doc, getDoc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';

export interface PatientRecord {
  uid: string;
  name: string;
  email: string;
  phone?: string;
  village?: string;
  age?: number | null;
  authMethod?: string;
  otpVerified?: boolean;
  isRegistered?: boolean;
  role?: string;
}

export type RoleCheckResult =
  | { status: 'is-doctor' }
  | { status: 'registered'; patient: PatientRecord }
  | { status: 'unregistered' };

export async function checkUserRoleAndRegistration(
  uid: string,
  email?: string | null
): Promise<RoleCheckResult> {
  // 1. Check Firestore doctors/{uid}
  try {
    if (db) {
      const doctorSnap = await getDoc(doc(db, 'doctors', uid));
      if (doctorSnap.exists()) {
        return { status: 'is-doctor' };
      }
    }
  } catch (err) {
    console.warn('Firestore doctor check skipped:', err);
  }

  // 2. Check backend /api/patients (also checks MongoDB Doctor collection)
  try {
    const params = new URLSearchParams({ uid });
    if (email) params.set('email', email);
    const res = await fetch(`/api/patients?${params.toString()}`, { cache: 'no-store' });

    if (res.status === 403) {
      const body = await res.json().catch(() => ({}));
      if (body?.isDoctor) {
        return { status: 'is-doctor' };
      }
    }

    if (res.ok) {
      const body = await res.json();
      if (body?.registered && body?.patient) {
        return { status: 'registered', patient: body.patient as PatientRecord };
      }
    }
  } catch (err) {
    console.warn('Backend patient check skipped:', err);
  }

  // 3. Fallback to Firestore patients/{uid}
  try {
    if (db) {
      const patientSnap = await getDoc(doc(db, 'patients', uid));
      if (patientSnap.exists()) {
        const fsData = patientSnap.data() as PatientRecord;
        if (fsData.role === 'patient' && fsData.isRegistered !== false) {
          return { status: 'registered', patient: fsData };
        }
      }
    }
  } catch (err) {
    console.warn('Firestore patient check skipped:', err);
  }

  return { status: 'unregistered' };
}

export async function savePatientProfile(payload: {
  uid: string;
  name: string;
  email: string;
  phone?: string;
  village?: string;
  age?: number | null;
  authMethod: 'email-otp' | 'email' | 'google';
  otpVerified: boolean;
}) {
  // Check if already a doctor in Firestore
  if (db) {
    try {
      const doctorSnap = await getDoc(doc(db, 'doctors', payload.uid));
      if (doctorSnap.exists()) {
        throw new Error(
          'This account is registered as a Doctor. The same user cannot register as both Doctor and Patient.'
        );
      }
    } catch (err: any) {
      if (err?.message?.includes('Doctor')) throw err;
    }
  }

  // Save to MongoDB backend (checks Doctor conflict & uniqueness when connected)
  const res = await fetch('/api/patients', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || 'Failed to register patient profile.');
  }

  // Mirror to Firestore patients/{uid}
  if (db) {
    try {
      await setDoc(doc(db, 'patients', payload.uid), {
        uid: payload.uid,
        name: payload.name,
        email: payload.email.toLowerCase(),
        phone: payload.phone || null,
        village: payload.village || '',
        age: payload.age ?? null,
        authMethod: payload.authMethod,
        otpVerified: payload.otpVerified,
        isRegistered: true,
        role: 'patient',
        createdAt: serverTimestamp(),
      });
    } catch (fsErr: any) {
      console.warn('Firestore patient mirror warning:', fsErr);
      if (fsErr?.code === 'permission-denied') {
        throw new Error(
          'Firestore denied patient registration (either this UID is already registered as a Doctor or Firestore rules need publishing).'
        );
      }
    }
  }
}

export async function markPatientOtpVerified(uid: string) {
  if (db) {
    try {
      await updateDoc(doc(db, 'patients', uid), { otpVerified: true });
    } catch (err) {
      console.warn('Firestore otpVerified update skipped:', err);
    }
  }

  try {
    await fetch('/api/patients', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ uid }),
    });
  } catch (err) {
    console.warn('Backend otpVerified update skipped:', err);
  }
}
