'use client';

import { useState } from 'react';
import { createUserWithEmailAndPassword, signInWithEmailAndPassword } from 'firebase/auth';
import { doc, getDoc, setDoc, serverTimestamp } from 'firebase/firestore';
import { auth, db } from '@/app/config/firebase';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from '@/components/ui/card';
import Link from 'next/link';
import { AlertCircle, Clock } from 'lucide-react';
import type { DoctorSignUpData } from '@/app/types/doctor';

export default function DoctorSignUpPage() {
  const [formData, setFormData] = useState<DoctorSignUpData>({
    email: '',
    password: '',
    name: '',
    licenseNumber: '',
    specialization: '',
  });
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleSignUp = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setError('');

    try {
      if (!auth || !db) {
        throw new Error(
          'Firebase is not configured. Ensure NEXT_PUBLIC_FIREBASE_* environment variables are set and restart the server.'
        );
      }

      if (!formData.email || !formData.password || !formData.name || !formData.licenseNumber) {
        throw new Error('Please fill in all required fields');
      }

      if (formData.licenseNumber.trim().length < 4) {
        throw new Error('Medical license number must be at least 4 characters for verification.');
      }

      // Check if email already belongs to a Patient before creating auth user
      const patientCheckRes = await fetch(
        `/api/patients?email=${encodeURIComponent(formData.email.trim().toLowerCase())}`,
        { cache: 'no-store' }
      ).catch(() => null);
      if (patientCheckRes?.ok) {
        throw new Error(
          'This email is already registered as a Patient. The same user cannot register as both Patient and Doctor.'
        );
      }

      // 1. Create Firebase Auth user (or recover an incomplete registration if password matches and no role doc exists)
      let user;
      let createdNewAuthUser = false;
      try {
        const userCredential = await createUserWithEmailAndPassword(
          auth,
          formData.email.trim(),
          formData.password
        );
        user = userCredential.user;
        createdNewAuthUser = true;
      } catch (authErr: any) {
        if (authErr?.code !== 'auth/email-already-in-use') {
          throw authErr;
        }
        const existingCred = await signInWithEmailAndPassword(
          auth,
          formData.email.trim(),
          formData.password
        );
        user = existingCred.user;

        const existingDoctorSnap = await getDoc(doc(db, 'doctors', user.uid)).catch(() => null);
        if (existingDoctorSnap?.exists()) {
          await auth.signOut();
          throw new Error(
            'This doctor account is already registered. Please wait for Firebase admin approval or sign in.'
          );
        }
      }

      // Ensure UID is not already a Patient in Firestore (best-effort if patients rules are published)
      try {
        const existingPatientSnap = await getDoc(doc(db, 'patients', user.uid));
        if (existingPatientSnap.exists()) {
          await auth.signOut();
          throw new Error(
            'This account is registered as a Patient. The same user cannot register as both Patient and Doctor.'
          );
        }
      } catch (patientCheckErr: any) {
        if (patientCheckErr?.message?.includes('Patient')) {
          throw patientCheckErr;
        }
        console.warn('Firestore patient pre-check skipped:', patientCheckErr);
      }

      // 2. Register pending doctor in backend (generates confidential credential, isApproved: false)
      const backendResponse = await fetch('/api/doctors', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          uid: user.uid,
          email: formData.email.trim(),
          name: formData.name.trim(),
          licenseNumber: formData.licenseNumber.trim(),
          specialization: formData.specialization?.trim() || null,
        }),
      });

      const backendData = await backendResponse.json().catch(() => ({}));

      if (!backendResponse.ok || !backendData?.verificationCredential) {
        if (createdNewAuthUser) {
          try {
            await user.delete();
          } catch {
            // ignore cleanup errors
          }
        } else {
          await auth.signOut().catch(() => {});
        }
        throw new Error(
          backendData?.error ||
            `Backend registration failed (HTTP ${backendResponse.status}). Please check your details and try again.`
        );
      }

      // 3. Create pending doctor document in Firebase Firestore for admin approval
      try {
        await setDoc(doc(db, 'doctors', user.uid), {
          uid: user.uid,
          email: formData.email.trim().toLowerCase(),
          name: formData.name.trim(),
          licenseNumber: formData.licenseNumber.trim(),
          specialization: formData.specialization?.trim() || null,
          verificationCredential: backendData.verificationCredential,
          createdAt: serverTimestamp(),
          isVerified: false,
          isApproved: false,
          role: 'doctor',
        });
      } catch (firestoreError: any) {
        console.warn('Firestore Error:', firestoreError);
        await fetch(`/api/doctors?uid=${encodeURIComponent(user.uid)}`, { method: 'DELETE' }).catch(() => {});
        if (createdNewAuthUser) {
          try {
            await user.delete();
          } catch {
            // ignore cleanup errors
          }
        } else {
          await auth.signOut().catch(() => {});
        }
        throw new Error(
          firestoreError.code === 'permission-denied'
            ? 'Firestore permission denied. Publish frontend/firestore.rules in Firebase Console → Firestore Database → Rules.'
            : 'Failed to create pending doctor record in Firebase Firestore.'
        );
      }

      // 4. Sign out until administrator approves the account in Firebase Console
      await auth.signOut();
      setSubmitted(true);
    } catch (error: any) {
      console.warn('Doctor signup error:', error);
      if (error.code === 'auth/email-already-in-use') {
        setError(
          'This email is already registered (either as a Doctor or Patient). One account can only be used for one role.'
        );
      } else if (error.code === 'auth/invalid-email') {
        setError('Invalid email address.');
      } else if (error.code === 'auth/weak-password') {
        setError('Password should be at least 6 characters.');
      } else {
        setError(error.message || 'Failed to create account');
      }
    } finally {
      setIsLoading(false);
    }
  };

  if (submitted) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50 py-12 px-4 sm:px-6 lg:px-8">
        <Card className="w-full max-w-md border-amber-200">
          <CardHeader className="text-center">
            <Clock className="h-12 w-12 text-amber-600 mx-auto mb-2" />
            <CardTitle className="text-2xl font-bold text-gray-900">
              Pending Firebase Admin Approval
            </CardTitle>
            <CardDescription>
              Your doctor registration for <span className="font-medium">{formData.email}</span> has been submitted.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="bg-amber-50 border border-amber-200 rounded-lg p-4 text-sm text-amber-900 space-y-2">
              <p className="font-medium">What happens next?</p>
              <ul className="list-disc pl-5 space-y-1">
                <li>An administrator will review your Medical License Number in Firebase Firestore.</li>
                <li>Once approved (`isApproved: true`), the administrator will share your confidential Doctor Credential ID.</li>
                <li>You can sign in on the Doctor Login page only after approval.</li>
              </ul>
            </div>
            <Button asChild variant="outline" className="w-full">
              <Link href="/doctor/login">Go to Doctor Sign In</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50 py-12 px-4 sm:px-6 lg:px-8">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle className="text-2xl font-bold text-center">Doctor Sign Up</CardTitle>
          <CardDescription className="text-center">
            Submit your medical credentials for Firebase administrator approval
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSignUp} className="space-y-4">
            {error && (
              <div className="bg-red-50 border border-red-200 text-red-600 px-4 py-3 rounded-md flex items-center gap-2">
                <AlertCircle size={16} />
                <p className="text-sm">{error}</p>
              </div>
            )}

            <div className="space-y-2">
              <label htmlFor="email" className="block text-sm font-medium text-gray-700">
                Email
              </label>
              <Input
                id="email"
                name="email"
                type="email"
                value={formData.email}
                onChange={handleChange}
                required
                className="block w-full"
                placeholder="doctor@example.com"
              />
            </div>

            <div className="space-y-2">
              <label htmlFor="password" className="block text-sm font-medium text-gray-700">
                Password
              </label>
              <Input
                id="password"
                name="password"
                type="password"
                value={formData.password}
                onChange={handleChange}
                required
                className="block w-full"
                placeholder="••••••••"
                minLength={6}
              />
            </div>

            <div className="space-y-2">
              <label htmlFor="name" className="block text-sm font-medium text-gray-700">
                Full Name
              </label>
              <Input
                id="name"
                name="name"
                type="text"
                value={formData.name}
                onChange={handleChange}
                required
                className="block w-full"
                placeholder="Dr. John Doe"
              />
            </div>

            <div className="space-y-2">
              <label htmlFor="licenseNumber" className="block text-sm font-medium text-gray-700">
                Medical License Number
              </label>
              <Input
                id="licenseNumber"
                name="licenseNumber"
                type="text"
                value={formData.licenseNumber}
                onChange={handleChange}
                required
                className="block w-full"
                placeholder="Enter your medical license number"
              />
              <p className="text-sm text-gray-500">
                Reviewed in Firebase before your account is approved for sign-in
              </p>
            </div>

            <div className="space-y-2">
              <label htmlFor="specialization" className="block text-sm font-medium text-gray-700">
                Specialization
              </label>
              <Input
                id="specialization"
                name="specialization"
                type="text"
                value={formData.specialization}
                onChange={handleChange}
                className="block w-full"
                placeholder="e.g., Cardiology, Pediatrics"
              />
            </div>

            <Button type="submit" className="w-full" disabled={isLoading}>
              {isLoading ? 'Submitting for Approval...' : 'Submit Registration'}
            </Button>
          </form>
        </CardContent>
        <CardFooter className="justify-center">
          <p className="text-sm text-gray-600">
            Already approved by admin?{' '}
            <Link href="/doctor/login" className="font-medium text-indigo-600 hover:text-indigo-500">
              Sign in
            </Link>
          </p>
        </CardFooter>
      </Card>
    </div>
  );
}
