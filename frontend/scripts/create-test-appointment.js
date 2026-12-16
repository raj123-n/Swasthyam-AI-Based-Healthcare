const { initializeApp } = require('firebase/app');
const { getFirestore, collection, addDoc, Timestamp } = require('firebase/firestore');

const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);
const db = getFirestore(app);

async function createTestAppointment() {
  try {
    const appointmentsRef = collection(db, 'appointments');
    
    const appointmentData = {
      patientId: 'test-patient-1',
      doctorId: 'YOUR_DOCTOR_ID', // Replace with actual doctor ID
      patientName: 'John Doe',
      date: Timestamp.fromDate(new Date()),
      time: '10:00 AM',
      status: 'pending',
      symptoms: 'Fever and headache',
      diagnosis: '',
      prescription: '',
      notes: '',
      createdAt: Timestamp.now(),
      updatedAt: Timestamp.now(),
    };

    const docRef = await addDoc(appointmentsRef, appointmentData);
    console.log('Test appointment created with ID:', docRef.id);
  } catch (error) {
    console.error('Error creating test appointment:', error);
  }
}

createTestAppointment();
