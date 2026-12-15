/* The one collection every role shares.
   One collection with a `role` field, rather than three collections, because
   login has to find a user by email BEFORE it knows which role they are.
   Three collections would mean three lookups on every login. */

const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const ROLES = ['doctor', 'receptionist', 'patient'];

/* Requirement 14: doctors and receptionists must not be able to use the
   system the moment they sign up — a stranger could claim to be a doctor.
   They land in 'pending' and a human with server access approves them.
   Patients are active after verifying their email address or phone number. */
const STATUSES = ['pending', 'active', 'rejected'];

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: [true, 'Name is required'], trim: true, maxlength: 80 },

    email: {
      type: String,
      required: [true, 'Email is required'],
      // unique:true builds a UNIQUE INDEX in MongoDB. That is what actually
      // prevents duplicate registrations — two simultaneous signups cannot
      // both pass a "does this email exist?" check, but only one can win
      // the index. We turn the resulting error into a 409 in the controller.
      unique: true,
      lowercase: true,
      trim: true,
      match: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Enter a valid email address'],
    },

    // Never "password". The name documents that the plaintext is not kept.
    passwordHash: { type: String, required: true, select: false },

    role: { type: String, enum: ROLES, required: true, index: true },

    status: { type: String, enum: STATUSES, required: true, default: 'pending', index: true },
    emailVerified: { type: Boolean, default: true },
    phoneVerified: { type: Boolean, default: false },

    // --- role-specific fields, validated only when that role applies ---
    specialization: {
      type: String,
      required: [function () { return this.role === 'doctor'; }, 'Specialization is required for doctors'],
    },
    licenseNumber: {
      type: String,
      required: [function () { return this.role === 'doctor'; }, 'License number is required for doctors'],
    },
    employeeId: {
      type: String,
      required: [function () { return this.role === 'receptionist'; }, 'Employee ID is required for receptionists'],
    },
    phone: { type: String, trim: true },

    approvedAt: Date,
    approvedBy: String,
    lastLoginAt: Date,
  },
  { timestamps: true }
);

/** Hash on the way in, so no caller can forget to.
 *  bcrypt is deliberately slow (cost 12 ≈ 250ms) — that is the point. It makes
 *  guessing billions of passwords from a stolen database impractical, and it
 *  salts each hash so two identical passwords store differently. */
userSchema.statics.hashPassword = function (plain) {
  return bcrypt.hash(plain, 12);
};

/** Compare in constant time. bcrypt.compare re-derives the hash using the salt
 *  stored inside the existing hash, so we never need the salt separately. */
userSchema.methods.verifyPassword = function (plain) {
  return bcrypt.compare(plain, this.passwordHash);
};

/** What is safe to send to the browser. The hash never leaves the server. */
userSchema.methods.toPublic = function () {
  return {
    id: this._id.toString(),
    name: this.name,
    email: this.email,
    role: this.role,
    status: this.status,
    emailVerified: this.emailVerified,
    phoneVerified: this.phoneVerified,
    specialization: this.specialization,
    employeeId: this.employeeId,
    createdAt: this.createdAt,
  };
};

module.exports = mongoose.model('User', userSchema);
module.exports.ROLES = ROLES;
module.exports.STATUSES = STATUSES;
