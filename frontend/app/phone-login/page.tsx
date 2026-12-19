'use client';

import { Suspense, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { AlertCircle, CheckCircle2, Loader2, Phone } from 'lucide-react';

type Mode = 'login' | 'register';
type Step = 'phone' | 'otp' | 'details' | 'registered';

function mapPhoneAuthError(err: any): string {
  const code = err?.code || '';
  if (code === 'auth/operation-not-allowed' || code === 'auth/billing-not-enabled') {
    return 'Phone OTP is not enabled in Firebase Console yet. Enable Authentication → Sign-in method → Phone (and add Test Phone Numbers for free testing).';
  }
  if (code === 'auth/invalid-phone-number') {
    return 'Invalid phone number. Enter a 10-digit mobile number or include country code (e.g. +919876543210).';
  }
  if (code === 'auth/invalid-verification-code') {
    return 'Invalid OTP code. Please double-check the 6-digit code and try again.';
  }
  if (code === 'auth/code-expired') {
    return 'OTP has expired. Please request a new OTP.';
  }
  if (code === 'auth/too-many-requests') {
    return 'Too many OTP attempts. Please wait a bit before trying again.';
  }
  return err?.message || 'Phone verification failed. Please try again.';
}

function PhoneAuthContent() {
  const searchParams = useSearchParams();
  const initialMode: Mode = searchParams.get('mode') === 'register' ? 'register' : 'login';

  const [mode, setMode] = useState<Mode>(initialMode);
  const [step, setStep] = useState<Step>('phone');
  const [phone, setPhone] = useState('');
  const [otp, setOtp] = useState('');
  const [verificationId, setVerificationId] = useState('');
  const [verifiedUid, setVerifiedUid] = useState('');
  const [verifiedPhone, setVerifiedPhone] = useState('');

  // First-time registration fields
  const [name, setName] = useState('');
  const [village, setVillage] = useState('');
  const [age, setAge] = useState('');
  const [email, setEmail] = useState('');

  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const router = useRouter();
  const { startPhoneSignIn, confirmPhoneSignIn, logout } = useAuth();

  const resetFlow = (nextMode: Mode) => {
    setMode(nextMode);
    setStep('phone');
    setOtp('');
    setVerificationId('');
    setVerifiedUid('');
    setVerifiedPhone('');
    setError('');
    setInfo('');
  };

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfo('');
    setIsLoading(true);

    try {
      const vid = await startPhoneSignIn(phone.trim());
      setVerificationId(vid);
      setStep('otp');
      setInfo('OTP sent to your phone number.');
    } catch (err: any) {
      console.error('Send OTP error:', err);
      setError(mapPhoneAuthError(err));
    } finally {
      setIsLoading(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfo('');
    setIsLoading(true);

    try {
      const verifiedUser = await confirmPhoneSignIn(verificationId, otp);
      const userPhone = verifiedUser.phoneNumber || phone.trim();

      const checkRes = await fetch(
        `/api/patients?uid=${encodeURIComponent(verifiedUser.uid)}&phone=${encodeURIComponent(userPhone)}`
      );

      if (mode === 'login') {
        if (!checkRes.ok) {
          await logout();
          setError(
            'This phone number is not registered yet. First-time patients must register before logging in.'
          );
          setStep('phone');
          return;
        }
        router.push('/dashboard');
        return;
      }

      // First-time registration mode
      if (checkRes.ok) {
        await logout();
        setError('This phone number is already registered. Please log in instead.');
        setMode('login');
        setStep('phone');
        setOtp('');
        return;
      }

      setVerifiedUid(verifiedUser.uid);
      setVerifiedPhone(userPhone);
      setStep('details');
      setInfo('Phone verified! Complete your first-time patient registration below.');
    } catch (err: any) {
      console.error('Verify OTP error:', err);
      setError(mapPhoneAuthError(err));
    } finally {
      setIsLoading(false);
    }
  };

  const handleCompleteRegistration = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setIsLoading(true);

    try {
      const res = await fetch('/api/patients', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          uid: verifiedUid,
          phone: verifiedPhone,
          name: name.trim(),
          village: village.trim(),
          age: age ? Number(age) : null,
          email: email.trim() || undefined,
          authMethod: 'phone',
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error || 'Failed to complete registration.');
      }

      // Sign out so the user logs in explicitly on the Patient Login flow
      await logout();
      setStep('registered');
    } catch (err: any) {
      console.error('Patient registration error:', err);
      setError(err.message || 'Failed to register patient.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50 py-12 px-4 sm:px-6 lg:px-8">
      <div id="recaptcha-container" />
      <Card className="w-full max-w-md">
        <CardHeader>
          <div className="flex items-center justify-center mb-2">
            <div className="w-12 h-12 rounded-full bg-green-100 flex items-center justify-center">
              <Phone className="h-6 w-6 text-green-700" />
            </div>
          </div>
          <CardTitle className="text-center text-2xl font-bold">
            {mode === 'register' ? 'Patient OTP Registration' : 'Patient OTP Login'}
          </CardTitle>
          <CardDescription className="text-center">
            {mode === 'register'
              ? 'First-time patients verify via OTP and register before logging in'
              : 'Log in with your registered phone number and OTP'}
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-4">
          {step !== 'registered' && step !== 'details' && (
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
                {mode === 'login' && error.includes('not registered') && (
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
            <div className="bg-green-50 border border-green-200 text-green-800 px-4 py-2.5 rounded-md text-sm">
              {info}
            </div>
          )}

          {step === 'phone' && (
            <form onSubmit={handleSendOtp} className="space-y-4">
              <div>
                <Label htmlFor="phone">Phone Number</Label>
                <Input
                  id="phone"
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  required
                  className="mt-1"
                  placeholder="+91 9876543210 or 10-digit number"
                />
                <p className="text-xs text-gray-500 mt-1">
                  10-digit numbers default to +91. Include country code for other regions.
                </p>
              </div>
              <Button type="submit" className="w-full bg-green-600 hover:bg-green-700" disabled={isLoading}>
                {isLoading ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Sending OTP...
                  </>
                ) : (
                  'Send OTP'
                )}
              </Button>
            </form>
          )}

          {step === 'otp' && (
            <form onSubmit={handleVerifyOtp} className="space-y-4">
              <div>
                <Label htmlFor="otp">Enter 6-Digit OTP</Label>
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
                    Verifying OTP...
                  </>
                ) : mode === 'register' ? (
                  'Verify OTP & Continue Registration'
                ) : (
                  'Verify OTP & Log In'
                )}
              </Button>
              <Button
                type="button"
                variant="outline"
                className="w-full"
                onClick={() => {
                  setStep('phone');
                  setOtp('');
                  setError('');
                  setInfo('');
                }}
              >
                Change Phone Number
              </Button>
            </form>
          )}

          {step === 'details' && (
            <form onSubmit={handleCompleteRegistration} className="space-y-4">
              <div>
                <Label htmlFor="regName">Full Name</Label>
                <Input
                  id="regName"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                  className="mt-1"
                  placeholder="Enter your full name"
                />
              </div>
              <div>
                <Label htmlFor="regVillage">Village / City</Label>
                <Input
                  id="regVillage"
                  type="text"
                  value={village}
                  onChange={(e) => setVillage(e.target.value)}
                  required
                  className="mt-1"
                  placeholder="Enter your village or city"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label htmlFor="regAge">Age</Label>
                  <Input
                    id="regAge"
                    type="number"
                    min={1}
                    max={120}
                    value={age}
                    onChange={(e) => setAge(e.target.value)}
                    className="mt-1"
                    placeholder="Age"
                  />
                </div>
                <div>
                  <Label htmlFor="regEmail">Email (Optional)</Label>
                  <Input
                    id="regEmail"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="mt-1"
                    placeholder="Optional"
                  />
                </div>
              </div>
              <Button type="submit" className="w-full bg-green-600 hover:bg-green-700" disabled={isLoading}>
                {isLoading ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Registering...
                  </>
                ) : (
                  'Complete Registration'
                )}
              </Button>
            </form>
          )}

          {step === 'registered' && (
            <div className="text-center space-y-4 py-2">
              <CheckCircle2 className="h-12 w-12 text-green-600 mx-auto" />
              <div className="space-y-1">
                <h3 className="font-semibold text-lg text-green-800">Registration Complete!</h3>
                <p className="text-sm text-gray-600">
                  Your phone number ({verifiedPhone}) is now registered. Log in via OTP to open your Patient Page.
                </p>
              </div>
              <Button
                className="w-full bg-green-600 hover:bg-green-700"
                onClick={() => {
                  setPhone(verifiedPhone);
                  resetFlow('login');
                }}
              >
                Proceed to Patient OTP Login
              </Button>
            </div>
          )}
        </CardContent>

        <CardFooter className="flex flex-col space-y-2 text-center text-sm text-gray-600">
          <Link href="/login" className="font-medium text-green-600 hover:text-green-500">
            Use Email / Google Sign In instead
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
      <PhoneAuthContent />
    </Suspense>
  );
}
