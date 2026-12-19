'use client';

import { useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { savePatientProfile, checkUserRoleAndRegistration } from '@/lib/patientClient';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { AlertCircle, CheckCircle2, Loader2, Mail } from 'lucide-react';

export default function SignUp() {
  const [name, setName] = useState('');
  const [village, setVillage] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [otp, setOtp] = useState('');
  const [otpToken, setOtpToken] = useState('');
  const [otpSent, setOtpSent] = useState(false);

  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [previewUrl, setPreviewUrl] = useState('');
  const [registered, setRegistered] = useState(false);
  const [isSendingOtp, setIsSendingOtp] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);
  const { signUp, signInWithGoogle, logout } = useAuth();

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfo('');
    setPreviewUrl('');

    if (password.length < 6) {
      setError('Password must be at least 6 characters long.');
      return;
    }

    setIsSendingOtp(true);
    try {
      const res = await fetch('/api/otp/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: email.trim(),
          name: name.trim(),
          purpose: 'register',
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.otpToken) {
        throw new Error(data?.error || 'Failed to send OTP to your email.');
      }
      setOtpToken(data.otpToken);
      setOtpSent(true);
      setInfo(data.message || `A 6-digit OTP has been sent to ${email.trim()}.`);
      if (data?.previewUrl) setPreviewUrl(data.previewUrl);
    } catch (err: any) {
      console.warn('Send Email OTP error:', err);
      setError(err.message || 'Failed to send OTP to your email.');
    } finally {
      setIsSendingOtp(false);
    }
  };

  const handleVerifyAndRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfo('');
    setPreviewUrl('');
    setIsLoading(true);

    try {
      // 1. Verify Email OTP
      const verifyRes = await fetch('/api/otp/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: email.trim(),
          otp: otp.trim(),
          otpToken,
          purpose: 'register',
        }),
      });
      const verifyData = await verifyRes.json().catch(() => ({}));
      if (!verifyRes.ok || !verifyData?.verified) {
        throw new Error(verifyData?.error || 'Invalid or expired OTP.');
      }

      // 2. Create Firebase Auth user
      const credential = await signUp(email.trim(), password);

      // 3. Enforce single role (block if Doctor)
      const roleCheck = await checkUserRoleAndRegistration(credential.user.uid, email.trim());
      if (roleCheck.status === 'is-doctor') {
        await logout();
        throw new Error(
          'This account is registered as a Doctor. The same user cannot register as both Doctor and Patient.'
        );
      }

      // 4. Save Patient profile
      await savePatientProfile({
        uid: credential.user.uid,
        name: name.trim(),
        email: email.trim().toLowerCase(),
        phone: phone.trim() || undefined,
        village: village.trim(),
        authMethod: 'email-otp',
        otpVerified: true,
      });

      await logout();
      setRegistered(true);
    } catch (err: any) {
      console.warn('Patient signup error:', err);
      await logout().catch(() => {});
      if (err.message?.includes('already-in-use')) {
        setError('This email is already registered. Please log in instead.');
      } else {
        setError(err.message || 'Failed to create patient account.');
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleGoogleSignUp = async () => {
    setIsGoogleLoading(true);
    setError('');
    setInfo('');
    setPreviewUrl('');

    try {
      const result = await signInWithGoogle();
      const roleCheck = await checkUserRoleAndRegistration(result.user.uid, result.user.email);

      if (roleCheck.status === 'is-doctor') {
        await logout();
        throw new Error(
          'This account is registered as a Doctor. The same user cannot register as both Doctor and Patient.'
        );
      }

      if (roleCheck.status === 'registered') {
        await logout();
        throw new Error('This Google account is already registered as a Patient. Please log in.');
      }

      await savePatientProfile({
        uid: result.user.uid,
        name: result.user.displayName || name.trim() || 'Patient',
        email: result.user.email || '',
        village: village.trim(),
        authMethod: 'google',
        otpVerified: false, // Will verify Email OTP on first login
      });

      await logout();
      setRegistered(true);
    } catch (err: any) {
      console.warn('Google signup error:', err);
      await logout().catch(() => {});
      setError(err.message || 'Failed to register with Google.');
    } finally {
      setIsGoogleLoading(false);
    }
  };

  if (registered) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50 py-12 px-4 sm:px-6 lg:px-8">
        <Card className="w-full max-w-md border-green-200">
          <CardHeader className="text-center">
            <CheckCircle2 className="h-12 w-12 text-green-600 mx-auto mb-2" />
            <CardTitle className="text-2xl font-bold text-green-800">
              Patient Registration Complete
            </CardTitle>
            <CardDescription>
              Your patient account is registered. Log in to access your Patient Page.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button asChild className="w-full bg-green-600 hover:bg-green-700">
              <Link href="/login">Go to Patient Login</Link>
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
          <CardTitle className="text-center text-3xl font-bold">Patient Registration</CardTitle>
          <CardDescription className="text-center">
            First-time patients verify via Email OTP to register (separate from Doctor accounts)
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

            <Button
              type="button"
              variant="outline"
              className="w-full"
              onClick={handleGoogleSignUp}
              disabled={isGoogleLoading}
            >
              {isGoogleLoading ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Registering...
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

            <div className="relative my-5">
              <div className="absolute inset-0 flex items-center">
                <div className="w-full border-t border-gray-300" />
              </div>
              <div className="relative flex justify-center text-xs uppercase">
                <span className="bg-white px-2 text-gray-500">Or register with Email OTP</span>
              </div>
            </div>

            {!otpSent ? (
              <form onSubmit={handleSendOtp} className="space-y-4">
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
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <Label htmlFor="village">Village / City</Label>
                    <Input
                      id="village"
                      type="text"
                      value={village}
                      onChange={(e) => setVillage(e.target.value)}
                      required
                      className="mt-1"
                      placeholder="Your village"
                    />
                  </div>
                  <div>
                    <Label htmlFor="phone">Phone (Optional)</Label>
                    <Input
                      id="phone"
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      className="mt-1"
                      placeholder="10-digit number"
                    />
                  </div>
                </div>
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
                    placeholder="Create a password"
                    minLength={6}
                  />
                  <p className="text-xs text-gray-500 mt-1">Must be at least 6 characters long</p>
                </div>
                <Button type="submit" className="w-full bg-green-600 hover:bg-green-700" disabled={isSendingOtp}>
                  {isSendingOtp ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Sending OTP to Email...
                    </>
                  ) : (
                    <>
                      <Mail className="mr-2 h-4 w-4" />
                      Send OTP to Registered Email
                    </>
                  )}
                </Button>
              </form>
            ) : (
              <form onSubmit={handleVerifyAndRegister} className="space-y-4">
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
                  <p className="text-xs text-gray-500 mt-1">
                    Check the inbox for <span className="font-medium">{email}</span>
                  </p>
                </div>
                <Button type="submit" className="w-full bg-green-600 hover:bg-green-700" disabled={isLoading}>
                  {isLoading ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Verifying OTP &amp; Registering...
                    </>
                  ) : (
                    'Verify Email OTP & Complete Registration'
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
                  Edit Details / Resend OTP
                </Button>
              </form>
            )}
          </div>
        </CardContent>
        <CardFooter className="flex flex-col space-y-2">
          <div className="text-center text-sm text-gray-600">
            Already registered?{' '}
            <Link href="/login" className="font-medium text-green-600 hover:text-green-500">
              Sign in
            </Link>
          </div>
        </CardFooter>
      </Card>
    </div>
  );
}
