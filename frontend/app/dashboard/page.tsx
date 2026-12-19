'use client';

import { useEffect, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { checkUserRoleAndRegistration, type PatientRecord } from '@/lib/patientClient';
import { withAuth } from '@/components/withAuth';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { LogOut, Stethoscope, Calendar, Bell, Loader2, User } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';

function DashboardPage() {
  const { user, logout } = useAuth();
  const router = useRouter();
  const [patient, setPatient] = useState<PatientRecord | null>(null);
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    let active = true;

    const verifyPatient = async () => {
      if (!user) return;
      try {
        const roleCheck = await checkUserRoleAndRegistration(user.uid, user.email);
        if (roleCheck.status !== 'registered' || roleCheck.patient.otpVerified !== true) {
          await logout();
          if (active) router.push('/login');
          return;
        }
        if (active) {
          setPatient(roleCheck.patient);
        }
      } catch (err) {
        console.warn('Failed to verify patient profile:', err);
      } finally {
        if (active) setChecking(false);
      }
    };

    verifyPatient();
    return () => {
      active = false;
    };
  }, [user, logout, router]);

  const handleLogout = async () => {
    try {
      await logout();
      router.push('/login');
    } catch (error) {
      console.warn('Failed to logout:', error);
    }
  };

  if (checking) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-green-600" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-7xl mx-auto">
        <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-4 mb-8">
          <div>
            <h1 className="text-3xl font-bold text-gray-900">Patient Page</h1>
            {patient && (
              <p className="text-sm text-gray-600 mt-1 flex items-center gap-2">
                <User className="h-4 w-4 text-green-600" />
                <span>
                  {patient.name}
                  {patient.village ? ` • ${patient.village}` : ''}
                  {patient.email ? ` • ${patient.email}` : ''}
                  {patient.phone ? ` • ${patient.phone}` : ''}
                </span>
              </p>
            )}
          </div>
          <div className="flex items-center gap-3">
            <Button asChild variant="outline">
              <Link href="/">Home</Link>
            </Button>
            <Button variant="outline" onClick={handleLogout} className="flex items-center gap-2">
              <LogOut className="h-4 w-4" />
              Logout
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Stethoscope className="h-5 w-5 text-green-600" />
                Symptom Checker
              </CardTitle>
              <CardDescription>Analyze your symptoms and see recommended doctors</CardDescription>
            </CardHeader>
            <CardContent>
              <Button asChild variant="link" className="p-0 text-green-700">
                <Link href="/symptoms">Check Symptoms</Link>
              </Button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Calendar className="h-5 w-5 text-green-600" />
                Appointments
              </CardTitle>
              <CardDescription>Book and track your doctor appointments</CardDescription>
            </CardHeader>
            <CardContent>
              <Button asChild variant="link" className="p-0 text-green-700">
                <Link href="/appointments">View Appointments</Link>
              </Button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Bell className="h-5 w-5 text-green-600" />
                Health Awareness
              </CardTitle>
              <CardDescription>Browse daily health tips and local camps</CardDescription>
            </CardHeader>
            <CardContent>
              <Button asChild variant="link" className="p-0 text-green-700">
                <Link href="/awareness">View Health Tips</Link>
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}

export default withAuth(DashboardPage);
