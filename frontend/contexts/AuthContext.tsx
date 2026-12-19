'use client';

import { createContext, useContext, useEffect, useState } from 'react';
import {
  User,
  UserCredential,
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPhoneNumber,
  signInWithPopup,
  signOut,
  GoogleAuthProvider,
  RecaptchaVerifier,
  PhoneAuthProvider,
  signInWithCredential,
} from 'firebase/auth';
import { auth } from '@/lib/firebase';

function formatPhoneNumber(phone: string): string {
  const cleaned = phone.replace(/[\s()-]/g, '');
  if (cleaned.startsWith('+')) return cleaned;
  if (/^\d{10}$/.test(cleaned)) return `+91${cleaned}`;
  return `+${cleaned}`;
}

interface AuthContextType {
  user: User | null;
  loading: boolean;
  signIn: (email: string, password: string) => Promise<UserCredential>;
  signUp: (email: string, password: string) => Promise<UserCredential>;
  signInWithGoogle: () => Promise<UserCredential>;
  startPhoneSignIn: (phoneNumber: string) => Promise<string>;
  confirmPhoneSignIn: (verificationId: string, code: string) => Promise<User>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!auth) {
      setLoading(false);
      return;
    }

    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setUser(user);
      setLoading(false);
    });

    return () => unsubscribe();
  }, []);

  const signIn = async (email: string, password: string): Promise<UserCredential> => {
    if (!auth) {
      throw new Error('Firebase is not configured. Check NEXT_PUBLIC_FIREBASE_* environment variables.');
    }
    try {
      const result = await signInWithEmailAndPassword(auth, email, password);
      setUser(result.user);
      return result;
    } catch (error: any) {
      throw error;
    }
  };

  const signUp = async (email: string, password: string): Promise<UserCredential> => {
    if (!auth) {
      throw new Error('Firebase is not configured. Check NEXT_PUBLIC_FIREBASE_* environment variables.');
    }
    try {
      const result = await createUserWithEmailAndPassword(auth, email, password);
      setUser(result.user);
      return result;
    } catch (error: any) {
      if (error.code === 'auth/email-already-in-use') {
        throw new Error('This email is already registered. Please try logging in instead.');
      }
      throw new Error(error.message);
    }
  };

  const signInWithGoogle = async (): Promise<UserCredential> => {
    if (!auth) {
      throw new Error('Firebase is not configured. Check NEXT_PUBLIC_FIREBASE_* environment variables.');
    }
    try {
      const provider = new GoogleAuthProvider();
      const result = await signInWithPopup(auth, provider);
      setUser(result.user);
      return result;
    } catch (error: any) {
      throw new Error(error.message);
    }
  };

  const startPhoneSignIn = async (phoneNumber: string): Promise<string> => {
    if (!auth) {
      throw new Error('Firebase is not configured. Check NEXT_PUBLIC_FIREBASE_* environment variables.');
    }
    try {
      if (window.recaptchaVerifier) {
        try {
          window.recaptchaVerifier.clear();
        } catch {
          // ignore stale verifier cleanup
        }
        window.recaptchaVerifier = null;
      }

      const verifier = new RecaptchaVerifier(auth, 'recaptcha-container', {
        size: 'invisible',
      });
      window.recaptchaVerifier = verifier;

      const formattedPhone = formatPhoneNumber(phoneNumber);
      const confirmationResult = await signInWithPhoneNumber(auth, formattedPhone, verifier);
      return confirmationResult.verificationId;
    } catch (error: any) {
      if (window.recaptchaVerifier) {
        try {
          window.recaptchaVerifier.clear();
        } catch {
          // ignore
        }
        window.recaptchaVerifier = null;
      }
      throw error;
    }
  };

  const confirmPhoneSignIn = async (verificationId: string, code: string): Promise<User> => {
    if (!auth) {
      throw new Error('Firebase is not configured. Check NEXT_PUBLIC_FIREBASE_* environment variables.');
    }
    try {
      const credential = PhoneAuthProvider.credential(verificationId, code.trim());
      const result = await signInWithCredential(auth, credential);
      setUser(result.user);
      return result.user;
    } catch (error: any) {
      throw error;
    }
  };

  const logout = async () => {
    if (!auth) {
      setUser(null);
      return;
    }
    try {
      await signOut(auth);
      setUser(null);
    } catch (error: any) {
      throw new Error(error.message);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        signIn,
        signUp,
        signInWithGoogle,
        startPhoneSignIn,
        confirmPhoneSignIn,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
