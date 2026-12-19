import mongoose from 'mongoose';

const patientSchema = new mongoose.Schema(
  {
    uid: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
    },
    phone: {
      type: String,
      unique: true,
      sparse: true,
      trim: true,
    },
    email: {
      type: String,
      unique: true,
      sparse: true,
      lowercase: true,
      trim: true,
    },
    village: {
      type: String,
      default: '',
      trim: true,
    },
    age: {
      type: Number,
      default: null,
    },
    authMethod: {
      type: String,
      enum: ['phone', 'email', 'google'],
      default: 'phone',
    },
    isRegistered: {
      type: Boolean,
      default: true,
    },
    role: {
      type: String,
      default: 'patient',
    },
  },
  {
    timestamps: true,
  }
);

const Patient = mongoose.models.Patient || mongoose.model('Patient', patientSchema);

export default Patient;
