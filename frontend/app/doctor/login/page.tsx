'use client';

import { useState } from 'react';
import { signInWithEmailAndPassword } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { useRouter } from 'next/navigation';
import { auth, db } from '@/app/config/firebase';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from '@/components/ui/card';
import Link from 'next/link';
import { AlertCircle } from 'lucide-react';

export default function DoctorLoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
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

      const userCredential = await signInWithEmailAndPassword(auth, email, password);
      const user = userCredential.user;

      let doctorData: { isApproved?: boolean; role?: string } | null = null;

      // Check Firestore first, then fall back to /api/doctors
      try {
        if (db) {
          const doctorRef = doc(db, 'doctors', user.uid);
          const doctorDoc = await getDoc(doctorRef);
          if (doctorDoc.exists()) {
            doctorData = doctorDoc.data() as { isApproved?: boolean; role?: string };
          }
        }
      } catch (firestoreError) {
        console.warn('Firestore doctor read failed, checking /api/doctors:', firestoreError);
      }

      if (!doctorData) {
        const res = await fetch(`/api/doctors?uid=${encodeURIComponent(user.uid)}`);
        if (res.ok) {
          doctorData = await res.json();
        }
      }

      if (!doctorData) {
        await auth.signOut();
        throw new Error('No doctor account found with these credentials.');
      }

      if (doctorData.isApproved === false) {
        await auth.signOut();
        throw new Error('Your account is pending approval. Please wait for admin verification.');
      }

      if (doctorData.role !== 'doctor') {
        await auth.signOut();
        throw new Error('Unauthorized access. This portal is for doctors only.');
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
      } else if (error.code === 'permission-denied') {
        setError('Access denied. Please contact support.');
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
            Enter your credentials to access your account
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

            <Button
              type="submit"
              className="w-full"
              disabled={isLoading}
            >
              {isLoading ? 'Signing in...' : 'Sign in'}
            </Button>
          </form>
        </CardContent>
        <CardFooter className="justify-center">
          <p className="text-sm text-gray-600">
            Don't have an account?{' '}
            <Link href="/doctor/signup" className="font-medium text-indigo-600 hover:text-indigo-500">
              Sign up
            </Link>
          </p>
        </CardFooter>
      </Card>
    </div>
  );
}
