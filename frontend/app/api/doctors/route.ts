import { NextRequest, NextResponse } from 'next/server';
import connectDB from '@/backend/config/db';
import Doctor from '@/backend/models/Doctor';

export async function POST(request: NextRequest) {
  try {
    await connectDB();
    const data = await request.json();

    const { uid, email, name, licenseNumber, specialization } = data;
    if (!uid || !email || !name || !licenseNumber) {
      return NextResponse.json(
        { error: 'uid, email, name, and licenseNumber are required' },
        { status: 400 }
      );
    }

    const doctor = await Doctor.findOneAndUpdate(
      { uid },
      {
        $set: {
          uid,
          email: String(email).toLowerCase(),
          name,
          licenseNumber,
          specialization: specialization || null,
          isApproved: true,
          role: 'doctor',
        },
      },
      { upsert: true, new: true }
    ).lean();

    return NextResponse.json(doctor, { status: 201 });
  } catch (error) {
    console.error('Doctor POST Error:', error);
    const message = error instanceof Error ? error.message : 'Failed to save doctor profile';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function GET(request: NextRequest) {
  try {
    await connectDB();
    const { searchParams } = new URL(request.url);
    const uid = searchParams.get('uid');
    const email = searchParams.get('email');

    if (!uid && !email) {
      return NextResponse.json({ error: 'uid or email is required' }, { status: 400 });
    }

    const query = uid ? { uid } : { email: String(email).toLowerCase() };
    const doctor = await Doctor.findOne(query).lean();

    if (!doctor) {
      return NextResponse.json({ error: 'Doctor account not found' }, { status: 404 });
    }

    return NextResponse.json(doctor);
  } catch (error) {
    console.error('Doctor GET Error:', error);
    const message = error instanceof Error ? error.message : 'Failed to fetch doctor profile';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
