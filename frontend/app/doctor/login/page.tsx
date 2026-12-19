'use client';

import { useState } from 'react';
import { signInWithEmailAndPassword } from 'firebase/auth';
import { useRouter } from 'next/navigation';
import { auth, db } from '@/app/config/firebase';
import { doc, getDoc } from 'firebase/firestore';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from '@/components/ui/card';
import Link from 'next/link';
import { AlertCircle, CheckCircle2, Mail } from 'lucide-react';

export default function DoctorLoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [credentialId, setCredentialId] = useState('');
  const [error, setError] = useState('');
  const [infoMessage, setInfoMessage] = useState('');
  const [previewUrl, setPreviewUrl] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isSendingEmail, setIsSendingEmail] = useState(false);
  const router = useRouter();

  const mapAuthError = (err: any) => {
    if (
      err.code === 'auth/user-not-found' ||
      err.code === 'auth/wrong-password' ||
      err.code === 'auth/invalid-credential'
    ) {
      return 'Invalid email or password';
    }
    if (err.code === 'auth/too-many-requests') {
      return 'Too many failed attempts. Please try again later.';
    }
    return err.message || 'Authentication failed';
  };

  const handleSendCredentialEmail = async () => {
    setError('');
    setInfoMessage('');
    setPreviewUrl('');

    if (!email.trim() || !password) {
      setError('Enter your registered email and password first so we can verify your identity and email your approved credential.');
      return;
    }

    setIsSendingEmail(true);
    try {
      if (!auth) {
        throw new Error(
          'Firebase is not configured. Ensure NEXT_PUBLIC_FIREBASE_* environment variables are set and restart the server.'
        );
      }

      const userCredential = await signInWithEmailAndPassword(auth, email.trim(), password);
      const user = userCredential.user;
      const idToken = await user.getIdToken();

      const res = await fetch('/api/doctors/send-credential', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          uid: user.uid,
          idToken,
        }),
      });

      const data = await res.json().catch(() => ({}));
      await auth.signOut();

      if (!res.ok) {
        throw new Error(data?.error || 'Failed to email Doctor Credential ID.');
      }

      setInfoMessage(
        data?.message || `Your approved Doctor Credential ID has been sent to ${email.trim()}.`
      );
      if (data?.previewUrl) {
        setPreviewUrl(data.previewUrl);
      }
    } catch (err: any) {
      console.warn('Send credential email warning:', err);
      setError(mapAuthError(err));
    } finally {
      setIsSendingEmail(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setError('');
    setInfoMessage('');
    setPreviewUrl('');

    try {
      if (!auth) {
        throw new Error(
          'Firebase is not configured. Ensure NEXT_PUBLIC_FIREBASE_* environment variables are set and restart the server.'
        );
      }

      if (!credentialId.trim()) {
        throw new Error('Please enter the Doctor Credential ID sent to your registered email.');
      }

      // 1. Authenticate with Firebase Auth
      const userCredential = await signInWithEmailAndPassword(auth, email.trim(), password);
      const user = userCredential.user;

      if (db) {
        try {
          const patientSnap = await getDoc(doc(db, 'patients', user.uid));
          if (patientSnap.exists()) {
            await auth.signOut();
            throw new Error(
              'This account is registered as a Patient. The same user cannot log in to both Patient and Doctor portals.'
            );
          }
        } catch (patientErr: any) {
          if (patientErr?.message?.includes('Patient')) {
            throw patientErr;
          }
          console.warn('Firestore patient check skipped on doctor login:', patientErr);
        }
      }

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
      console.warn('Doctor login warning:', error);
      setError(mapAuthError(error));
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
            Sign in with your email, password, and the Doctor Credential ID sent after Firebase approval
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleLogin} className="space-y-4">
            {error && (
              <div className="bg-red-50 border border-red-200 text-red-600 px-4 py-3 rounded-md flex items-start gap-2">
                <AlertCircle size={16} className="mt-0.5 flex-shrink-0" />
                <p className="text-sm">{error}</p>
              </div>
            )}

            {infoMessage && (
              <div className="bg-green-50 border border-green-200 text-green-800 px-4 py-3 rounded-md flex items-start gap-2">
                <CheckCircle2 size={16} className="mt-0.5 flex-shrink-0 text-green-600" />
                <div className="text-sm space-y-1">
                  <p>{infoMessage}</p>
                  {previewUrl && (
                    <a
                      href={previewUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-block font-semibold underline text-green-900"
                    >
                      Open Test Email Preview
                    </a>
                  )}
                </div>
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
              <div className="flex items-center justify-between">
                <label htmlFor="credentialId" className="block text-sm font-medium text-gray-700">
                  Verified Doctor Credential ID
                </label>
                <button
                  type="button"
                  onClick={handleSendCredentialEmail}
                  disabled={isSendingEmail}
                  className="text-xs font-medium text-indigo-600 hover:text-indigo-500 inline-flex items-center gap-1 disabled:opacity-50"
                >
                  <Mail className="h-3.5 w-3.5" />
                  {isSendingEmail ? 'Sending email...' : 'Email My Credential'}
                </button>
              </div>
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
                Approved in Firebase? Enter your email &amp; password and click &quot;Email My Credential&quot; to receive it in your inbox.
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
              Register for approval
            </Link>
          </p>
        </CardFooter>
      </Card>
    </div>
  );
}
