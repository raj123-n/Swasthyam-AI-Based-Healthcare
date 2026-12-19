'use client';

import { useState } from 'react';
import { signInWithEmailAndPassword } from 'firebase/auth';
import { useRouter } from 'next/navigation';
import { auth } from '@/app/config/firebase';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from '@/components/ui/card';
import Link from 'next/link';
import { AlertCircle } from 'lucide-react';

export default function DoctorLoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [credentialId, setCredentialId] = useState('');
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const router = useRouter();

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setError('');

    try {
      if (!auth) {
        throw new Error(
          'Firebase is not configured. Ensure NEXT_PUBLIC_FIREBASE_* environment variables are set and restart the server.'
        );
      }

      if (!credentialId.trim()) {
        throw new Error('Please enter your backend-verified Doctor Credential ID.');
      }

      // 1. Authenticate with Firebase Auth
      const userCredential = await signInWithEmailAndPassword(auth, email.trim(), password);
      const user = userCredential.user;
      const idToken = await user.getIdToken();

      // 2. Verify Firebase Firestore approval & Doctor Credential ID on backend
      const verifyResponse = await fetch('/api/doctors/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          uid: user.uid,
          email: user.email,
          credentialId: credentialId.trim().toUpperCase(),
          idToken,
        }),
      });

      const verifyData = await verifyResponse.json().catch(() => ({}));

      if (!verifyResponse.ok || !verifyData?.verified) {
        await auth.signOut();
        throw new Error(
          verifyData?.error || 'Backend credential verification failed. Please check your Doctor Credential ID.'
        );
      }

      router.push('/doctor/dashboard');
    } catch (error: any) {
      if (
        error.code === 'auth/user-not-found' ||
        error.code === 'auth/wrong-password' ||
        error.code === 'auth/invalid-credential'
      ) {
        setError('Invalid email or password');
      } else if (error.code === 'auth/too-many-requests') {
        setError('Too many failed attempts. Please try again later.');
      } else {
        setError(error.message || 'Failed to login');
      }
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50 py-12 px-4 sm:px-6 lg:px-8">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle className="text-2xl font-bold text-center">Doctor Login</CardTitle>
          <CardDescription className="text-center">
            Sign in with your verified Doctor Credential ID issued during registration
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleLogin} className="space-y-4">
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
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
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
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                className="block w-full"
                placeholder="••••••••"
              />
            </div>

            <div className="space-y-2">
              <label htmlFor="credentialId" className="block text-sm font-medium text-gray-700">
                Verified Doctor Credential ID
              </label>
              <Input
                id="credentialId"
                type="text"
                value={credentialId}
                onChange={(e) => setCredentialId(e.target.value)}
                required
                className="block w-full uppercase font-mono"
                placeholder="DOC-XXXXXXXX"
              />
              <p className="text-xs text-gray-500">
                Issued and verified by the backend when you first registered
              </p>
            </div>

            <Button type="submit" className="w-full" disabled={isLoading}>
              {isLoading ? 'Verifying & Signing in...' : 'Sign in'}
            </Button>
          </form>
        </CardContent>
        <CardFooter className="justify-center">
          <p className="text-sm text-gray-600">
            First time here?{' '}
            <Link href="/doctor/signup" className="font-medium text-indigo-600 hover:text-indigo-500">
              Register & verify account
            </Link>
          </p>
        </CardFooter>
      </Card>
    </div>
  );
}
