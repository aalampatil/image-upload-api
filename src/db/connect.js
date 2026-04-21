import mongoose from 'mongoose';

export async function connectDB(uri) {
  // Your code here
  try {
    if (!uri) {
      throw Error("MongoDB URI is required")
    }
    await mongoose.connect(uri)
    return mongoose.connection
  } catch (error) {
    throw error
  }
}
