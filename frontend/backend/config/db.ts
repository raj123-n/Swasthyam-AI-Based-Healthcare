import mongoose from 'mongoose';

interface MongooseCache {
  conn: typeof mongoose | null;
  promise: Promise<typeof mongoose> | null;
}

declare global {
  var _mongooseCache: MongooseCache | undefined;
}

const cached: MongooseCache = globalThis._mongooseCache || {
  conn: null,
  promise: null,
};
globalThis._mongooseCache = cached;

export const connectDB = async () => {
  const envUri = process.env.MONGODB_URI?.trim();
  const isHostedProd = Boolean(process.env.VERCEL || process.env.NODE_ENV === 'production');

  if (!envUri && isHostedProd) {
    throw new Error(
      'MONGODB_URI is not configured. Add your MongoDB Atlas connection string in Vercel Environment Variables.'
    );
  }

  const mongoUri = envUri || 'mongodb://127.0.0.1:27017/swasthya';

  if (cached.conn && mongoose.connection.readyState === 1) {
    return cached.conn;
  }

  if (!cached.promise) {
    cached.promise = mongoose
      .connect(mongoUri, {
        serverSelectionTimeoutMS: 5000,
        socketTimeoutMS: 45000,
        bufferCommands: false,
      })
      .then((m) => m);
  }

  try {
    cached.conn = await cached.promise;
    return cached.conn;
  } catch (error) {
    cached.promise = null;
    console.error('MongoDB connection error:', error);
    throw error;
  }
};

export default connectDB;
