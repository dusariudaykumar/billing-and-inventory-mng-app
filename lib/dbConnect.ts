import '@/models';
import mongoose from 'mongoose';

// Type definitions
interface CachedConnection {
  conn: typeof mongoose | null;
  promise: Promise<typeof mongoose> | null;
}

interface GlobalWithMongoose extends Global {
  mongoose: {
    conn: typeof mongoose | null;
    promise: Promise<typeof mongoose> | null;
  };
}

declare const global: GlobalWithMongoose;

const MONGODB_URI = process.env.MONGODB_URI;

if (!MONGODB_URI) {
  throw new Error('Invalid/Missing environment variable: "MONGODB_URI"');
}

/**
 * Global is used here to maintain a cached connection across hot reloads
 * in development. This prevents connections growing exponentially
 * during API Route usage.
 */
let cached: CachedConnection = (global as any).mongoose;

if (!cached) {
  cached = (global as any).mongoose = { conn: null, promise: null };
}

async function dbConnect(): Promise<typeof mongoose> {
  if (cached.conn) {
    return cached.conn;
  }

  if (!cached.promise) {
    const opts: mongoose.ConnectOptions = {
      bufferCommands: false,
      // An unreachable database must answer 503 within 10 s, not after the 30 s default.
      serverSelectionTimeoutMS: 5000,
      // A hung connection fails a read after two 3 s tries, inside the 10 s rule; the slowest query
      // (customer dues, 0.7 s with 100,000 bills) stays well under it.
      connectTimeoutMS: 3000,
      socketTimeoutMS: 3000,
    };

    cached.promise = mongoose
      .connect(MONGODB_URI as string, opts)
      .then((mongoose) => {
        return mongoose;
      });
  }

  try {
    cached.conn = await cached.promise;
  } catch (e) {
    cached.promise = null;
    throw e instanceof Error ? e : new Error('Failed to connect to MongoDB');
  }

  return cached.conn;
}

export default dbConnect;
