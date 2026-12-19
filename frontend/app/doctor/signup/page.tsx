'use client';

import { useState } from 'react';
import { createUserWithEmailAndPassword } from 'firebase/auth';
import { doc, setDoc, serverTimestamp } from 'firebase/firestore';
import { auth, db } from '@/app/config/firebase';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from '@/components/ui/card';
import Link from 'next/link';
import { AlertCircle, CheckCircle2, Copy, Check } from 'lucide-react';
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
  const [issuedCredential, setIssuedCredential] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleCopyCredential = async () => {
    if (!issuedCredential) return;
    try {
      await navigator.clipboard.writeText(issuedCredential);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleSignUp = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setError('');

    try {
      if (!auth) {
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

      // 1. Create Firebase Auth user
      const userCredential = await createUserWithEmailAndPassword(
        auth,
        formData.email.trim(),
        formData.password
      );
      const user = userCredential.user;

      // 2. Verify with backend and receive issued Doctor Credential ID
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
        try {
          await user.delete();
        } catch {
          // ignore cleanup errors
        }
        throw new Error(
          backendData?.error || 'Backend verification failed. Please check your details and try again.'
        );
      }

      // 3. Best-effort sync to Firestore
      try {
        if (db) {
          await setDoc(doc(db, 'doctors', user.uid), {
            uid: user.uid,
            email: formData.email.trim().toLowerCase(),
            name: formData.name.trim(),
            licenseNumber: formData.licenseNumber.trim(),
            specialization: formData.specialization?.trim() || null,
            verificationCredential: backendData.verificationCredential,
            createdAt: serverTimestamp(),
            isVerified: true,
            isApproved: true,
            role: 'doctor',
          });
        }
      } catch (firestoreError) {
        console.warn('Firestore mirror skipped:', firestoreError);
      }

      // 4. Require explicit sign-in on /doctor/login using the issued credential
      await auth.signOut();
      setIssuedCredential(backendData.verificationCredential);
    } catch (error: any) {
      console.error('Signup Error:', error);
      if (error.code === 'auth/email-already-in-use') {
        setError('An account with this email already exists.');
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

  if (issuedCredential) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50 py-12 px-4 sm:px-6 lg:px-8">
        <Card className="w-full max-w-md border-green-200">
          <CardHeader className="text-center">
            <CheckCircle2 className="h-12 w-12 text-green-600 mx-auto mb-2" />
            <CardTitle className="text-2xl font-bold text-green-800">
              Account Verified by Backend
            </CardTitle>
            <CardDescription>
              Save your backend-verified Doctor Credential ID. You will need it to sign in on the Doctor Sign In page.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="bg-green-50 border border-green-200 rounded-lg p-4 text-center">
              <p className="text-xs uppercase tracking-wider text-green-700 font-medium mb-1">
                Verified Doctor Credential ID
              </p>
              <div className="flex items-center justify-center gap-2">
                <span className="text-xl font-mono font-bold text-green-900">
                  {issuedCredential}
                </span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleCopyCredential}
                  className="h-8 px-2"
                >
                  {copied ? <Check className="h-4 w-4 text-green-600" /> : <Copy className="h-4 w-4" />}
                </Button>
              </div>
            </div>
            <p className="text-xs text-gray-600 text-center">
              Registered email: <span className="font-medium">{formData.email}</span>
            </p>
            <Button asChild className="w-full bg-green-600 hover:bg-green-700">
              <Link href="/doctor/login">Proceed to Doctor Sign In</Link>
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
            Register once to get your backend-verified Doctor Credential ID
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
                Verified by backend to issue your Doctor Credential ID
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
              {isLoading ? 'Verifying & Creating Account...' : 'Create & Verify Account'}
            </Button>
          </form>
        </CardContent>
        <CardFooter className="justify-center">
          <p className="text-sm text-gray-600">
            Already have a verified credential?{' '}
            <Link href="/doctor/login" className="font-medium text-indigo-600 hover:text-indigo-500">
              Sign in
            </Link>
          </p>
        </CardFooter>
      </Card>
    </div>
  );
}
