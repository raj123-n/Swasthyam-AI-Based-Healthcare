'use client';

import { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { auth, db } from '@/app/config/firebase';
import { doc, getDoc } from 'firebase/firestore';
import { API_ENDPOINTS } from '@/app/config/api';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import {
  Calendar as CalendarIcon,
  Clock,
  Edit,
  LogOut,
  Stethoscope,
  UserCheck,
  CheckCircle2,
  XCircle,
  AlertCircle,
  Phone,
  MapPin,
  Search,
  RefreshCw,
  ShieldCheck,
  FileText,
  Copy,
  Check,
  Mail,
  Award,
} from 'lucide-react';
import type { Appointment } from '@/app/types/appointment';

interface DoctorProfile {
  uid: string;
  name: string;
  email: string;
  licenseNumber: string;
  specialization?: string | null;
  verificationCredential: string;
  isApproved: boolean;
}

type DashboardTab = 'all' | 'pending' | 'confirmed' | 'completed' | 'cancelled' | 'profile';

const STATUS_BADGE_MAP: Record<Appointment['status'], string> = {
  pending: 'bg-amber-100 text-amber-800 border-amber-200',
  confirmed: 'bg-blue-100 text-blue-800 border-blue-200',
  completed: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  cancelled: 'bg-rose-100 text-rose-800 border-rose-200',
};

export default function DoctorDashboard() {
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [selectedAppointment, setSelectedAppointment] = useState<Appointment | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<DashboardTab>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [doctorProfile, setDoctorProfile] = useState<DoctorProfile | null>(null);
  const [copiedCredential, setCopiedCredential] = useState(false);
  const router = useRouter();

  const fetchAppointments = useCallback(async (doctorEmail: string) => {
    try {
      setIsLoading(true);
      let response = await fetch(
        `${API_ENDPOINTS.appointments}?doctorEmail=${encodeURIComponent(doctorEmail)}`,
        { headers: { Accept: 'application/json' }, cache: 'no-store' }
      );

      let data: Appointment[] = [];
      if (response.ok) {
        data = await response.json();
        if (Array.isArray(data) && data.length === 0) {
          response = await fetch(API_ENDPOINTS.appointments, {
            headers: { Accept: 'application/json' },
            cache: 'no-store',
          });
          if (!response.ok) {
            const errJson = await response.json().catch(() => ({}));
            throw new Error(errJson?.error || 'Failed to load appointments');
          }
          data = await response.json();
        }
      } else {
        const errJson = await response.json().catch(() => ({}));
        throw new Error(errJson?.error || 'Failed to load appointments');
      }

      setAppointments(Array.isArray(data) ? data : []);
      setError(null);
    } catch (err) {
      console.warn('Error fetching appointments:', err);
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to load appointments. Verify MONGODB_URI is configured.'
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!auth) {
      setError('Firebase configuration is missing. Set NEXT_PUBLIC_FIREBASE_* environment variables.');
      setIsLoading(false);
      return;
    }

    const unsubscribe = auth.onAuthStateChanged(async (user) => {
      if (!user) {
        router.push('/doctor/login');
        return;
      }

      try {
        if (!db) {
          await auth.signOut();
          router.push('/doctor/login');
          return;
        }

        const doctorSnap = await getDoc(doc(db, 'doctors', user.uid));
        try {
          const patientSnap = await getDoc(doc(db, 'patients', user.uid));
          if (patientSnap.exists()) {
            await auth.signOut();
            router.push('/doctor/login');
            return;
          }
        } catch (patientErr) {
          console.warn('Firestore patient check skipped on doctor dashboard:', patientErr);
        }
        const fsData = doctorSnap.exists() ? doctorSnap.data() : null;
        if (!fsData || fsData.isApproved !== true || fsData.role !== 'doctor') {
          await auth.signOut();
          router.push('/doctor/login');
          return;
        }

        setDoctorProfile({
          uid: user.uid,
          name: fsData.name || 'Doctor',
          email: fsData.email || user.email || '',
          licenseNumber: fsData.licenseNumber || 'Verified',
          specialization: fsData.specialization || 'General Medicine',
          verificationCredential: fsData.verificationCredential || '',
          isApproved: true,
        });

        await fetchAppointments(user.email || '');
      } catch (verifyErr) {
        console.warn('Error verifying doctor session:', verifyErr);
        await auth.signOut();
        router.push('/doctor/login');
      }
    });

    return () => unsubscribe();
  }, [router, fetchAppointments]);

  const handleUpdateAppointment = async (
    appointmentId: string,
    updates: Partial<Appointment>
  ) => {
    try {
      setIsSaving(true);
      const response = await fetch(`/api/appointments/${appointmentId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updates),
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.error || 'Failed to update appointment');
      }

      if (auth.currentUser) {
        await fetchAppointments(auth.currentUser.email || '');
      }
      setSelectedAppointment(null);
      setError(null);
    } catch (err) {
      console.warn('Error updating appointment:', err);
      setError(err instanceof Error ? err.message : 'Failed to update appointment.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleLogout = async () => {
    try {
      await auth.signOut();
      router.push('/doctor/login');
    } catch (err) {
      console.warn('Error logging out:', err);
      setError('Failed to log out. Please try again.');
    }
  };

  const handleCopyCredential = async () => {
    if (!doctorProfile?.verificationCredential) return;
    try {
      await navigator.clipboard.writeText(doctorProfile.verificationCredential);
      setCopiedCredential(true);
      setTimeout(() => setCopiedCredential(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  const counts = {
    all: appointments.length,
    pending: appointments.filter((a) => a.status === 'pending').length,
    confirmed: appointments.filter((a) => a.status === 'confirmed').length,
    completed: appointments.filter((a) => a.status === 'completed').length,
    cancelled: appointments.filter((a) => a.status === 'cancelled').length,
  };

  const filteredAppointments = appointments.filter((appointment) => {
    const matchesStatus =
      activeTab === 'all' || activeTab === 'profile' || appointment.status === activeTab;
    const q = searchQuery.trim().toLowerCase();
    if (!q) return matchesStatus;
    return (
      matchesStatus &&
      (appointment.patientName?.toLowerCase().includes(q) ||
        appointment.patientPhone?.toLowerCase().includes(q) ||
        appointment.village?.toLowerCase().includes(q) ||
        appointment.symptoms?.toLowerCase().includes(q) ||
        appointment.doctorType?.toLowerCase().includes(q))
    );
  });

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Top Clinical Navigation Bar */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-lg bg-emerald-600 text-white flex items-center justify-center shadow-sm">
              <Stethoscope className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-lg font-bold text-slate-900">Swasthyam Doctor Portal</h1>
                {doctorProfile?.verificationCredential && (
                  <span className="inline-flex items-center gap-1 text-xs font-mono font-medium bg-emerald-50 text-emerald-700 border border-emerald-200 px-2.5 py-0.5 rounded-full">
                    <ShieldCheck className="h-3.5 w-3.5" />
                    {doctorProfile.verificationCredential}
                  </span>
                )}
              </div>
              {doctorProfile && (
                <p className="text-xs text-slate-500">
                  Dr. {doctorProfile.name}
                  {doctorProfile.specialization ? ` • ${doctorProfile.specialization}` : ''}
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => auth?.currentUser && fetchAppointments(auth.currentUser.email || '')}
              disabled={isLoading}
              className="hidden sm:inline-flex"
            >
              <RefreshCw className={`h-4 w-4 mr-1.5 ${isLoading ? 'animate-spin' : ''}`} />
              Refresh
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setActiveTab('profile')}
              className="hidden sm:inline-flex"
            >
              <UserCheck className="h-4 w-4 mr-1.5" />
              Profile
            </Button>
            <Button variant="ghost" size="sm" onClick={handleLogout} className="text-slate-700">
              <LogOut className="h-4 w-4 mr-1.5" />
              Logout
            </Button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        {error && (
          <div className="p-4 bg-amber-50 border border-amber-200 text-amber-900 rounded-lg flex items-start gap-3">
            <AlertCircle className="h-5 w-5 text-amber-600 mt-0.5 flex-shrink-0" />
            <div className="text-sm">
              <p className="font-medium">Appointment Feed Notice</p>
              <p className="text-amber-800">{error}</p>
            </div>
          </div>
        )}

        {/* Summary KPI Cards */}
        <section className="grid grid-cols-2 lg:grid-cols-5 gap-4">
          <Card
            className={`cursor-pointer transition-all hover:shadow-md ${
              activeTab === 'all' ? 'ring-2 ring-emerald-500' : ''
            }`}
            onClick={() => setActiveTab('all')}
          >
            <CardContent className="p-4">
              <p className="text-xs font-medium text-slate-500 uppercase">Total</p>
              <p className="text-2xl font-bold text-slate-900 mt-1">{counts.all}</p>
              <p className="text-xs text-slate-500 mt-1">All appointments</p>
            </CardContent>
          </Card>

          <Card
            className={`cursor-pointer transition-all hover:shadow-md ${
              activeTab === 'pending' ? 'ring-2 ring-amber-500' : ''
            }`}
            onClick={() => setActiveTab('pending')}
          >
            <CardContent className="p-4">
              <p className="text-xs font-medium text-amber-700 uppercase">Pending</p>
              <p className="text-2xl font-bold text-amber-700 mt-1">{counts.pending}</p>
              <p className="text-xs text-slate-500 mt-1">Awaiting confirmation</p>
            </CardContent>
          </Card>

          <Card
            className={`cursor-pointer transition-all hover:shadow-md ${
              activeTab === 'confirmed' ? 'ring-2 ring-blue-500' : ''
            }`}
            onClick={() => setActiveTab('confirmed')}
          >
            <CardContent className="p-4">
              <p className="text-xs font-medium text-blue-700 uppercase">Confirmed</p>
              <p className="text-2xl font-bold text-blue-700 mt-1">{counts.confirmed}</p>
              <p className="text-xs text-slate-500 mt-1">Scheduled visits</p>
            </CardContent>
          </Card>

          <Card
            className={`cursor-pointer transition-all hover:shadow-md ${
              activeTab === 'completed' ? 'ring-2 ring-emerald-600' : ''
            }`}
            onClick={() => setActiveTab('completed')}
          >
            <CardContent className="p-4">
              <p className="text-xs font-medium text-emerald-700 uppercase">Completed</p>
              <p className="text-2xl font-bold text-emerald-700 mt-1">{counts.completed}</p>
              <p className="text-xs text-slate-500 mt-1">Consultations finished</p>
            </CardContent>
          </Card>

          <Card
            className={`cursor-pointer transition-all hover:shadow-md col-span-2 lg:col-span-1 ${
              activeTab === 'cancelled' ? 'ring-2 ring-rose-500' : ''
            }`}
            onClick={() => setActiveTab('cancelled')}
          >
            <CardContent className="p-4">
              <p className="text-xs font-medium text-rose-700 uppercase">Cancelled</p>
              <p className="text-2xl font-bold text-rose-700 mt-1">{counts.cancelled}</p>
              <p className="text-xs text-slate-500 mt-1">Closed / cancelled</p>
            </CardContent>
          </Card>
        </section>

        {/* Tabs + Search */}
        <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as DashboardTab)} className="space-y-6">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <TabsList className="flex flex-wrap h-auto bg-white border border-slate-200 p-1">
              <TabsTrigger value="all">All ({counts.all})</TabsTrigger>
              <TabsTrigger value="pending">Pending ({counts.pending})</TabsTrigger>
              <TabsTrigger value="confirmed">Confirmed ({counts.confirmed})</TabsTrigger>
              <TabsTrigger value="completed">Completed ({counts.completed})</TabsTrigger>
              <TabsTrigger value="cancelled">Cancelled ({counts.cancelled})</TabsTrigger>
              <TabsTrigger value="profile">Doctor Profile</TabsTrigger>
            </TabsList>

            {activeTab !== 'profile' && (
              <div className="relative w-full md:w-72">
                <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <Input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search patient, village, symptoms..."
                  className="pl-9 bg-white"
                />
              </div>
            )}
          </div>

          {/* Doctor Profile Tab */}
          <TabsContent value="profile">
            {doctorProfile ? (
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                <Card className="lg:col-span-2 border-slate-200">
                  <CardHeader className="border-b bg-emerald-50/60">
                    <div className="flex items-start justify-between gap-4">
                      <div className="flex items-center gap-4">
                        <div className="h-14 w-14 rounded-full bg-emerald-600 text-white flex items-center justify-center text-xl font-bold">
                          {doctorProfile.name.charAt(0).toUpperCase()}
                        </div>
                        <div>
                          <CardTitle className="text-xl text-slate-900">
                            Dr. {doctorProfile.name}
                          </CardTitle>
                          <CardDescription className="text-emerald-800 font-medium">
                            {doctorProfile.specialization || 'General Medicine'}
                          </CardDescription>
                        </div>
                      </div>
                      <Badge className="bg-emerald-100 text-emerald-800 border border-emerald-200">
                        Verified &amp; Approved
                      </Badge>
                    </div>
                  </CardHeader>
                  <CardContent className="p-6 grid sm:grid-cols-2 gap-6">
                    <div className="space-y-1">
                      <p className="text-xs font-medium text-slate-500 uppercase flex items-center gap-1.5">
                        <Mail className="h-3.5 w-3.5" /> Registered Email
                      </p>
                      <p className="text-sm font-medium text-slate-900">{doctorProfile.email}</p>
                    </div>

                    <div className="space-y-1">
                      <p className="text-xs font-medium text-slate-500 uppercase flex items-center gap-1.5">
                        <Award className="h-3.5 w-3.5" /> Medical License Number
                      </p>
                      <p className="text-sm font-medium text-slate-900">{doctorProfile.licenseNumber}</p>
                    </div>

                    <div className="space-y-1 sm:col-span-2">
                      <p className="text-xs font-medium text-slate-500 uppercase flex items-center gap-1.5">
                        <ShieldCheck className="h-3.5 w-3.5" /> Verified Doctor Credential ID
                      </p>
                      <div className="flex items-center gap-2 mt-1">
                        <span className="font-mono text-sm font-semibold bg-slate-100 px-3 py-1.5 rounded border border-slate-200">
                          {doctorProfile.verificationCredential}
                        </span>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={handleCopyCredential}
                        >
                          {copiedCredential ? (
                            <>
                              <Check className="h-4 w-4 mr-1 text-emerald-600" /> Copied
                            </>
                          ) : (
                            <>
                              <Copy className="h-4 w-4 mr-1" /> Copy
                            </>
                          )}
                        </Button>
                      </div>
                    </div>
                  </CardContent>
                </Card>

                <Card className="border-slate-200">
                  <CardHeader>
                    <CardTitle className="text-base">Practice Summary</CardTitle>
                    <CardDescription>Live consultation overview</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="flex justify-between items-center py-2 border-b">
                      <span className="text-sm text-slate-600">Total Appointments</span>
                      <span className="font-semibold text-slate-900">{counts.all}</span>
                    </div>
                    <div className="flex justify-between items-center py-2 border-b">
                      <span className="text-sm text-slate-600">Pending Queue</span>
                      <span className="font-semibold text-amber-700">{counts.pending}</span>
                    </div>
                    <div className="flex justify-between items-center py-2 border-b">
                      <span className="text-sm text-slate-600">Confirmed Visits</span>
                      <span className="font-semibold text-blue-700">{counts.confirmed}</span>
                    </div>
                    <div className="flex justify-between items-center py-2">
                      <span className="text-sm text-slate-600">Completed</span>
                      <span className="font-semibold text-emerald-700">{counts.completed}</span>
                    </div>
                  </CardContent>
                </Card>
              </div>
            ) : null}
          </TabsContent>

          {/* Appointment List Tabs */}
          {(['all', 'pending', 'confirmed', 'completed', 'cancelled'] as const).map((tabKey) => (
            <TabsContent key={tabKey} value={tabKey}>
              {isLoading ? (
                <div className="bg-white rounded-xl border border-slate-200 p-12 text-center">
                  <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-emerald-600 mx-auto" />
                  <p className="mt-3 text-sm text-slate-600">Loading appointments...</p>
                </div>
              ) : filteredAppointments.length === 0 ? (
                <div className="bg-white rounded-xl border border-slate-200 p-12 text-center space-y-2">
                  <CalendarIcon className="h-10 w-10 text-slate-300 mx-auto" />
                  <h3 className="text-base font-semibold text-slate-800">
                    No {tabKey === 'all' ? '' : tabKey} appointments found
                  </h3>
                  <p className="text-sm text-slate-500 max-w-md mx-auto">
                    {searchQuery
                      ? 'Try clearing your search filter to view all matching appointments.'
                      : 'New patient bookings will appear here automatically once scheduled.'}
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                  {filteredAppointments.map((appointment) => (
                    <Card
                      key={appointment._id}
                      className="border-slate-200 hover:shadow-md transition-shadow flex flex-col justify-between bg-white"
                    >
                      <div>
                        <CardHeader className="pb-3">
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <CardTitle className="text-lg text-slate-900">
                                {appointment.patientName}
                              </CardTitle>
                              {appointment.doctorType && (
                                <p className="text-xs text-emerald-700 font-medium mt-0.5">
                                  {appointment.doctorType}
                                </p>
                              )}
                            </div>
                            <span
                              className={`text-xs font-medium px-2.5 py-0.5 rounded-full border capitalize ${
                                STATUS_BADGE_MAP[appointment.status] || 'bg-slate-100 text-slate-700'
                              }`}
                            >
                              {appointment.status}
                            </span>
                          </div>
                          <div className="grid grid-cols-2 gap-2 pt-2 text-xs text-slate-600">
                            <div className="flex items-center gap-1.5">
                              <CalendarIcon className="h-3.5 w-3.5 text-slate-400" />
                              <span>{new Date(appointment.appointmentDate).toLocaleDateString()}</span>
                            </div>
                            <div className="flex items-center gap-1.5">
                              <Clock className="h-3.5 w-3.5 text-slate-400" />
                              <span>{appointment.appointmentTime || appointment.preferredTime}</span>
                            </div>
                            {appointment.patientPhone && (
                              <div className="flex items-center gap-1.5">
                                <Phone className="h-3.5 w-3.5 text-slate-400" />
                                <span>{appointment.patientPhone}</span>
                              </div>
                            )}
                            {appointment.village && (
                              <div className="flex items-center gap-1.5">
                                <MapPin className="h-3.5 w-3.5 text-slate-400" />
                                <span className="truncate">{appointment.village}</span>
                              </div>
                            )}
                          </div>
                        </CardHeader>

                        <CardContent className="space-y-3 pt-0 text-sm">
                          <div className="bg-slate-50 rounded-md p-2.5 border border-slate-100">
                            <p className="text-xs font-semibold text-slate-600 uppercase">Symptoms</p>
                            <p className="text-slate-800 mt-0.5">{appointment.symptoms}</p>
                          </div>

                          {appointment.diagnosis && (
                            <div>
                              <p className="text-xs font-semibold text-slate-600 uppercase">Diagnosis</p>
                              <p className="text-slate-700">{appointment.diagnosis}</p>
                            </div>
                          )}

                          {appointment.prescription && (
                            <div>
                              <p className="text-xs font-semibold text-slate-600 uppercase">Prescription</p>
                              <p className="text-slate-700">{appointment.prescription}</p>
                            </div>
                          )}

                          {appointment.notes && (
                            <div>
                              <p className="text-xs font-semibold text-slate-600 uppercase">Notes</p>
                              <p className="text-slate-700">{appointment.notes}</p>
                            </div>
                          )}
                        </CardContent>
                      </div>

                      <div className="px-6 py-3 bg-slate-50 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          {appointment.status === 'pending' && (
                            <>
                              <Button
                                size="sm"
                                className="h-8 bg-blue-600 hover:bg-blue-700 text-xs"
                                onClick={() =>
                                  handleUpdateAppointment(appointment._id, { status: 'confirmed' })
                                }
                              >
                                <CheckCircle2 className="h-3.5 w-3.5 mr-1" /> Confirm
                              </Button>
                              <Button
                                size="sm"
                                variant="outline"
                                className="h-8 text-xs text-rose-700 border-rose-200 hover:bg-rose-50"
                                onClick={() =>
                                  handleUpdateAppointment(appointment._id, { status: 'cancelled' })
                                }
                              >
                                <XCircle className="h-3.5 w-3.5 mr-1" /> Cancel
                              </Button>
                            </>
                          )}
                          {appointment.status === 'confirmed' && (
                            <Button
                              size="sm"
                              className="h-8 bg-emerald-600 hover:bg-emerald-700 text-xs"
                              onClick={() =>
                                handleUpdateAppointment(appointment._id, { status: 'completed' })
                              }
                            >
                              <CheckCircle2 className="h-3.5 w-3.5 mr-1" /> Complete
                            </Button>
                          )}
                        </div>

                        <Button
                          size="sm"
                          variant="outline"
                          className="h-8 text-xs"
                          onClick={() => setSelectedAppointment(appointment)}
                        >
                          <Edit className="h-3.5 w-3.5 mr-1" /> Diagnosis &amp; Rx
                        </Button>
                      </div>
                    </Card>
                  ))}
                </div>
              )}
            </TabsContent>
          ))}
        </Tabs>
      </main>

      {/* Controlled Edit / Clinical Consultation Dialog */}
      <Dialog
        open={Boolean(selectedAppointment)}
        onOpenChange={(open) => !open && setSelectedAppointment(null)}
      >
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <FileText className="h-5 w-5 text-emerald-600" />
              Consultation Record — {selectedAppointment?.patientName}
            </DialogTitle>
            <DialogDescription>
              Update status, diagnosis, prescription, and clinical notes.
            </DialogDescription>
          </DialogHeader>

          {selectedAppointment && (
            <div className="space-y-4 py-2">
              <div className="space-y-1.5">
                <label className="text-sm font-medium">Status</label>
                <Select
                  value={selectedAppointment.status}
                  onValueChange={(value: Appointment['status']) =>
                    setSelectedAppointment((prev) => (prev ? { ...prev, status: value } : null))
                  }
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Select status" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="pending">Pending</SelectItem>
                    <SelectItem value="confirmed">Confirmed</SelectItem>
                    <SelectItem value="completed">Completed</SelectItem>
                    <SelectItem value="cancelled">Cancelled</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <label className="text-sm font-medium">Diagnosis</label>
                <Textarea
                  value={selectedAppointment.diagnosis || ''}
                  onChange={(e) =>
                    setSelectedAppointment((prev) =>
                      prev ? { ...prev, diagnosis: e.target.value } : null
                    )
                  }
                  placeholder="Enter clinical diagnosis"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-sm font-medium">Prescription</label>
                <Textarea
                  value={selectedAppointment.prescription || ''}
                  onChange={(e) =>
                    setSelectedAppointment((prev) =>
                      prev ? { ...prev, prescription: e.target.value } : null
                    )
                  }
                  placeholder="Enter prescribed medicines and dosage"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-sm font-medium">Doctor Notes</label>
                <Textarea
                  value={selectedAppointment.notes || ''}
                  onChange={(e) =>
                    setSelectedAppointment((prev) =>
                      prev ? { ...prev, notes: e.target.value } : null
                    )
                  }
                  placeholder="Enter follow-up instructions or notes"
                />
              </div>
            </div>
          )}

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setSelectedAppointment(null)}
              disabled={isSaving}
            >
              Cancel
            </Button>
            <Button
              className="bg-emerald-600 hover:bg-emerald-700"
              disabled={isSaving}
              onClick={() => {
                if (selectedAppointment) {
                  handleUpdateAppointment(selectedAppointment._id, {
                    status: selectedAppointment.status,
                    diagnosis: selectedAppointment.diagnosis,
                    prescription: selectedAppointment.prescription,
                    notes: selectedAppointment.notes,
                  });
                }
              }}
            >
              {isSaving ? 'Saving...' : 'Save Changes'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
