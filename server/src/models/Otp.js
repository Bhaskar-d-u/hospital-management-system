/* A one-time code, stored hashed and short-lived.

   Why hash a 6-digit code? If someone reads the database they could otherwise
   use any outstanding code. Hashing costs nothing here and removes that.
   Cost 8 rather than 12 because the code dies in five minutes and brute force
   is already capped by OTP_MAX_ATTEMPTS. */

const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const otpSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    codeHash: {
      type: String,
      required: function () { return this.provider !== 'msg91-widget'; },
    },
    provider: { type: String, enum: ['local', 'msg91', 'msg91-widget'], default: 'msg91' },
    reqId: String,
    phone: String,
    purpose: { type: String, enum: ['login', 'registration'], default: 'login' },
    attempts: { type: Number, default: 0 },
    consumedAt: Date,

    // MongoDB deletes the document itself once this time passes.
    // expireAfterSeconds: 0 means "expire AT the value in this field".
    expiresAt: { type: Date, required: true, index: { expires: 0 } },
  },
  { timestamps: true }
);

otpSchema.statics.hashCode = (code) => bcrypt.hash(code, 8);
otpSchema.methods.verifyCode = function (code) { return bcrypt.compare(code, this.codeHash); };

module.exports = mongoose.model('Otp', otpSchema);
