import mongoose from 'mongoose';

const userSchema = new mongoose.Schema(
  {
    email: { type: String, required: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true },
    name: { type: String, required: true, trim: true },
  },
  { timestamps: true },
);

// Unique index is the source of truth for "one account per email"; the service also checks
// first to return a friendly 409, and the error handler maps a racing E11000 to 409 too.
userSchema.index({ email: 1 }, { unique: true });

export const User = mongoose.model('User', userSchema);

/**
 * Public shape of a user. passwordHash never leaves the service layer.
 * @param {{ _id: unknown, email: string, name: string, createdAt?: Date }} user
 */
export function toPublicUser(user) {
  return { id: String(user._id), email: user.email, name: user.name, createdAt: user.createdAt };
}
