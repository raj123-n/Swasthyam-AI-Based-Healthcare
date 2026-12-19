'use client';

import { useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { checkUserRoleAndRegistration, markPatientOtpVerified } from '@/lib/patientClient';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { AlertCircle, Loader2, Mail } from 'lucide-react';

export default function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [pendingOtpUid, setPendingOtpUid] = useState('');
  const [pendingOtpEmail, setPendingOtpEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [otpToken, setOtpToken] = useState('');
  const [needsFirstTimeOtp, setNeedsFirstTimeOtp] = useState(false);

  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [previewUrl, setPreviewUrl] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);
  const router = useRouter();
  const { signIn, signInWithGoogle, logout } = useAuth();

  const handleAuthenticatedPatient = async (uid: string, userEmail?: string | null) => {
    const roleCheck = await checkUserRoleAndRegistration(uid, userEmail);

    if (roleCheck.status === 'is-doctor') {
      await logout();
      throw new Error(
        'This account is registered as a Doctor. The same user cannot log in to both Doctor and Patient portals.'
      );
    }

    if (roleCheck.status === 'unregistered') {
      await logout();
      throw new Error(
        'No registered patient account found. First-time patients must register with Email OTP first.'
      );
    }

    // Require Email OTP verification if this is the patient's first-time login without prior OTP verification
    if (roleCheck.patient.otpVerified !== true) {
      const targetEmail = (userEmail || roleCheck.patient.email || '').trim().toLowerCase();
      const otpRes = await fetch('/api/otp/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: targetEmail,
          name: roleCheck.patient.name,
          purpose: 'login',
        }),
      });
      const otpData = await otpRes.json().catch(() => ({}));
      if (!otpRes.ok || !otpData?.otpToken) {
        await logout();
        throw new Error(
          otpData?.error || 'First-time login requires Email OTP verification, but OTP sending failed.'
        );
      }

      setPendingOtpUid(uid);
      setPendingOtpEmail(targetEmail);
      setOtpToken(otpData.otpToken);
      setNeedsFirstTimeOtp(true);
      setPreviewUrl(otpData?.previewUrl || '');
      setInfo(
        otpData?.message ||
          `First-time login verification: a 6-digit OTP has been sent to ${targetEmail}.`
      );
      return;
    }

    router.push('/dashboard');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setError('');
    setInfo('');

    try {
      const credential = await signIn(email.trim(), password);
      await handleAuthenticatedPatient(credential.user.uid, credential.user.email);
    } catch (err: any) {
      console.warn('Patient login error:', err);
      const code = err?.code || '';
      if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') {
        setError('Invalid email or password.');
      } else {
        setError(err.message || 'Failed to login. Please try again.');
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setIsGoogleLoading(true);
    setError('');
    setInfo('');

    try {
      const credential = await signInWithGoogle();
      await handleAuthenticatedPatient(credential.user.uid, credential.user.email);
    } catch (err: any) {
      console.warn('Google login error:', err);
      setError(err.message || 'Failed to login with Google. Please try again.');
    } finally {
      setIsGoogleLoading(false);
    }
  };

  const handleVerifyFirstLoginOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setError('');

    try {
      const res = await fetch('/api/otp/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: pendingOtpEmail,
          otp: otp.trim(),
          otpToken,
          purpose: 'login',
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.verified) {
        throw new Error(data?.error || 'Invalid or expired OTP.');
      }

      await markPatientOtpVerified(pendingOtpUid);
      router.push('/dashboard');
    } catch (err: any) {
      setError(err.message || 'OTP verification failed.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50 py-12 px-4 sm:px-6 lg:px-8">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle className="text-center text-3xl font-bold">Patient Login</CardTitle>
          <CardDescription className="text-center">
            {needsFirstTimeOtp
              ? 'Verify the OTP sent to your registered email to finish your first login'
              : 'Sign in with your registered Patient account (Doctor accounts cannot log in here)'}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            {error && (
              <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-md flex items-start gap-2 text-sm">
                <AlertCircle className="h-4 w-4 mt-0.5 flex-shrink-0" />
                <p>{error}</p>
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

            {needsFirstTimeOtp ? (
              <form onSubmit={handleVerifyFirstLoginOtp} className="space-y-4">
                <div>
                  <Label htmlFor="firstOtp">Enter 6-Digit Email OTP</Label>
                  <Input
                    id="firstOtp"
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
                      Verifying OTP...
                    </>
                  ) : (
                    'Verify OTP & Open Patient Page'
                  )}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  className="w-full"
                  onClick={async () => {
                    await logout();
                    setNeedsFirstTimeOtp(false);
                    setOtp('');
                    setInfo('');
                  }}
                >
                  Cancel
                </Button>
              </form>
            ) : (
              <>
                <Button asChild variant="outline" className="w-full border-green-300 text-green-700 hover:bg-green-50">
                  <Link href="/phone-login?mode=login" className="flex items-center justify-center gap-2">
                    <Mail className="h-4 w-4" />
                    Sign in with Email OTP
                  </Link>
                </Button>

                <Button
                  type="button"
                  variant="outline"
                  className="w-full"
                  onClick={handleGoogleSignIn}
                  disabled={isGoogleLoading}
                >
                  {isGoogleLoading ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Signing in...
                    </>
                  ) : (
                    <>
                      <svg className="mr-2 h-4 w-4" viewBox="0 0 24 24">
                        <path
                          d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                          fill="#4285F4"
                        />
                        <path
                          d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                          fill="#34A853"
                        />
                        <path
                          d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                          fill="#FBBC05"
                        />
                        <path
                          d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                          fill="#EA4335"
                        />
                      </svg>
                      Continue with Google
                    </>
                  )}
                </Button>

                <div className="relative my-6">
                  <div className="absolute inset-0 flex items-center">
                    <div className="w-full border-t border-gray-300" />
                  </div>
                  <div className="relative flex justify-center text-xs uppercase">
                    <span className="bg-white px-2 text-gray-500">Or continue with email</span>
                  </div>
                </div>

                <form onSubmit={handleSubmit} className="space-y-4">
                  <div>
                    <Label htmlFor="email">Email address</Label>
                    <Input
                      id="email"
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      required
                      className="mt-1"
                      placeholder="Enter your email"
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
                      placeholder="Enter your password"
                    />
                  </div>
                  <Button type="submit" className="w-full" disabled={isLoading}>
                    {isLoading ? (
                      <>
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                        Signing in...
                      </>
                    ) : (
                      'Sign in with Email'
                    )}
                  </Button>
                </form>
              </>
            )}
          </div>
        </CardContent>
        <CardFooter className="flex flex-col space-y-4">
          <div className="text-center text-sm text-gray-600">
            First time here?{' '}
            <Link href="/signup" className="font-medium text-green-600 hover:text-green-500">
              Register with Email OTP
            </Link>
          </div>
        </CardFooter>
      </Card>
    </div>
  );
}
