'use client';

import { Suspense, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import {
  checkUserRoleAndRegistration,
  markPatientOtpVerified,
  savePatientProfile,
} from '@/lib/patientClient';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { AlertCircle, CheckCircle2, Loader2, Mail } from 'lucide-react';

type Mode = 'login' | 'register';

function EmailOtpContent() {
  const searchParams = useSearchParams();
  const initialMode: Mode = searchParams.get('mode') === 'register' ? 'register' : 'login';

  const [mode, setMode] = useState<Mode>(initialMode);
  const [name, setName] = useState('');
  const [village, setVillage] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [otp, setOtp] = useState('');
  const [otpToken, setOtpToken] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [registeredDone, setRegisteredDone] = useState(false);

  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [previewUrl, setPreviewUrl] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const router = useRouter();
  const { signIn, signUp, logout } = useAuth();

  const resetFlow = (nextMode: Mode) => {
    setMode(nextMode);
    setOtp('');
    setOtpToken('');
    setOtpSent(false);
    setRegisteredDone(false);
    setError('');
    setInfo('');
    setPreviewUrl('');
  };

  const handleSendEmailOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfo('');
    setPreviewUrl('');
    setIsLoading(true);

    try {
      if (mode === 'register' && password.length < 6) {
        throw new Error('Password must be at least 6 characters long.');
      }

      // In login mode, verify Firebase credentials first so we confirm ownership and role
      if (mode === 'login') {
        const cred = await signIn(email.trim(), password);
        const roleCheck = await checkUserRoleAndRegistration(cred.user.uid, cred.user.email);

        if (roleCheck.status === 'is-doctor') {
          await logout();
          throw new Error(
            'This account is registered as a Doctor. The same user cannot log in to both Doctor and Patient portals.'
          );
        }

        if (roleCheck.status === 'unregistered') {
          await logout();
          throw new Error(
            'No registered patient account found. First-time patients must register before logging in.'
          );
        }

        await logout();
      }

      const res = await fetch('/api/otp/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: email.trim(),
          name: name.trim(),
          purpose: mode,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.otpToken) {
        throw new Error(data?.error || 'Failed to send OTP to your registered email.');
      }

      setOtpToken(data.otpToken);
      setOtpSent(true);
      setInfo(data.message || `6-digit OTP sent to ${email.trim()}.`);
      if (data?.previewUrl) setPreviewUrl(data.previewUrl);
    } catch (err: any) {
      console.warn('Email OTP send warning:', err);
      const code = err?.code || '';
      if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') {
        setError('Invalid email or password.');
      } else {
        setError(err.message || 'Failed to send OTP.');
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleVerifyOtpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfo('');
    setPreviewUrl('');
    setIsLoading(true);

    try {
      const verifyRes = await fetch('/api/otp/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: email.trim(),
          otp: otp.trim(),
          otpToken,
          purpose: mode,
        }),
      });
      const verifyData = await verifyRes.json().catch(() => ({}));
      if (!verifyRes.ok || !verifyData?.verified) {
        throw new Error(verifyData?.error || 'Invalid or expired OTP.');
      }

      if (mode === 'register') {
        const cred = await signUp(email.trim(), password);
        const roleCheck = await checkUserRoleAndRegistration(cred.user.uid, email.trim());
        if (roleCheck.status === 'is-doctor') {
          await logout();
          throw new Error(
            'This account is registered as a Doctor. Same user cannot register as both Doctor and Patient.'
          );
        }

        await savePatientProfile({
          uid: cred.user.uid,
          name: name.trim(),
          email: email.trim().toLowerCase(),
          village: village.trim(),
          authMethod: 'email-otp',
          otpVerified: true,
        });

        await logout();
        setRegisteredDone(true);
        return;
      }

      // Login mode
      const cred = await signIn(email.trim(), password);
      const roleCheck = await checkUserRoleAndRegistration(cred.user.uid, cred.user.email);
      if (roleCheck.status !== 'registered') {
        await logout();
        throw new Error('Only registered patient accounts can access the Patient Page.');
      }

      await markPatientOtpVerified(cred.user.uid);
      router.push('/dashboard');
    } catch (err: any) {
      console.warn('Email OTP verify warning:', err);
      await logout().catch(() => {});
      setError(err.message || 'Verification failed.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50 py-12 px-4 sm:px-6 lg:px-8">
      <Card className="w-full max-w-md">
        <CardHeader>
          <div className="flex items-center justify-center mb-2">
            <div className="w-12 h-12 rounded-full bg-green-100 flex items-center justify-center">
              <Mail className="h-6 w-6 text-green-700" />
            </div>
          </div>
          <CardTitle className="text-center text-2xl font-bold">
            {mode === 'register' ? 'Patient Email OTP Registration' : 'Patient Email OTP Login'}
          </CardTitle>
          <CardDescription className="text-center">
            OTP is sent to your registered email address (not phone SMS)
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-4">
          {!registeredDone && !otpSent && (
            <Tabs value={mode} onValueChange={(v) => resetFlow(v as Mode)} className="w-full">
              <TabsList className="grid w-full grid-cols-2">
                <TabsTrigger value="login">Patient Login</TabsTrigger>
                <TabsTrigger value="register">First-Time Register</TabsTrigger>
              </TabsList>
            </Tabs>
          )}

          {error && (
            <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-md flex items-start gap-2 text-sm">
              <AlertCircle className="h-4 w-4 mt-0.5 flex-shrink-0" />
              <div className="space-y-1">
                <p>{error}</p>
                {mode === 'login' && error.includes('register before') && (
                  <button
                    type="button"
                    onClick={() => resetFlow('register')}
                    className="font-semibold underline text-red-800"
                  >
                    Switch to First-Time Register
                  </button>
                )}
              </div>
            </div>
          )}

          {info && !error && (
            <div className="bg-green-50 border border-green-200 text-green-800 px-4 py-2.5 rounded-md text-sm space-y-1">
              <p>{info}</p>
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
          )}

          {registeredDone ? (
            <div className="text-center space-y-4 py-2">
              <CheckCircle2 className="h-12 w-12 text-green-600 mx-auto" />
              <div className="space-y-1">
                <h3 className="font-semibold text-lg text-green-800">Registration Complete!</h3>
                <p className="text-sm text-gray-600">
                  {email} is now registered. Log in to access your Patient Page.
                </p>
              </div>
              <Button
                className="w-full bg-green-600 hover:bg-green-700"
                onClick={() => resetFlow('login')}
              >
                Proceed to Patient Login
              </Button>
            </div>
          ) : !otpSent ? (
            <form onSubmit={handleSendEmailOtp} className="space-y-4">
              {mode === 'register' && (
                <>
                  <div>
                    <Label htmlFor="name">Full Name</Label>
                    <Input
                      id="name"
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      required
                      className="mt-1"
                      placeholder="Enter your full name"
                    />
                  </div>
                  <div>
                    <Label htmlFor="village">Village / City</Label>
                    <Input
                      id="village"
                      type="text"
                      value={village}
                      onChange={(e) => setVillage(e.target.value)}
                      required
                      className="mt-1"
                      placeholder="Enter your village or city"
                    />
                  </div>
                </>
              )}
              <div>
                <Label htmlFor="email">Registered Email Address</Label>
                <Input
                  id="email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  className="mt-1"
                  placeholder="patient@example.com"
                />
              </div>
              <div>
                <Label htmlFor="password">Password</Label>
                <Input
                  id="password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  className="mt-1"
                  placeholder="••••••••"
                  minLength={6}
                />
              </div>
              <Button type="submit" className="w-full bg-green-600 hover:bg-green-700" disabled={isLoading}>
                {isLoading ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Sending Email OTP...
                  </>
                ) : (
                  'Send OTP to Registered Email'
                )}
              </Button>
            </form>
          ) : (
            <form onSubmit={handleVerifyOtpSubmit} className="space-y-4">
              <div>
                <Label htmlFor="otp">Enter 6-Digit Email OTP</Label>
                <Input
                  id="otp"
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  value={otp}
                  onChange={(e) => setOtp(e.target.value)}
                  required
                  className="mt-1 tracking-widest text-center text-lg font-mono"
                  placeholder="123456"
                />
              </div>
              <Button type="submit" className="w-full bg-green-600 hover:bg-green-700" disabled={isLoading}>
                {isLoading ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Verifying...
                  </>
                ) : mode === 'register' ? (
                  'Verify OTP & Register'
                ) : (
                  'Verify OTP & Log In'
                )}
              </Button>
              <Button
                type="button"
                variant="outline"
                className="w-full"
                onClick={() => {
                  setOtpSent(false);
                  setOtp('');
                  setError('');
                  setInfo('');
                }}
              >
                Back
              </Button>
            </form>
          )}
        </CardContent>

        <CardFooter className="flex flex-col space-y-2 text-center text-sm text-gray-600">
          <Link href="/login" className="font-medium text-green-600 hover:text-green-500">
            Back to Standard Patient Login
          </Link>
        </CardFooter>
      </Card>
    </div>
  );
}

export default function PhoneLoginPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-green-600" />
        </div>
      }
    >
      <EmailOtpContent />
    </Suspense>
  );
}
