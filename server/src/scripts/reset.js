/* Empty the database.

   Usage:
     npm run reset            wipe every user and OTP, leave it empty
     npm run reset -- --seed  wipe, then recreate the four demo accounts

   Destructive on purpose — it prints what it is about to remove first. */
require('dotenv').config();
const mongoose = require('mongoose');
const { connectDB } = require('../config/db');
const User = require('../models/User');
const Otp = require('../models/Otp');

(async () => {
  await connectDB(process.env.MONGODB_URI);

  const users = await User.find().select('email role status');
  const otps = await Otp.countDocuments();

  if (!users.length && !otps) {
    console.log('\n  Already empty.\n');
    return mongoose.disconnect();
  }

  console.log(`\n  Removing ${users.length} user(s) and ${otps} OTP challenge(s):\n`);
  users.forEach((u) => console.log(`    ${u.role.padEnd(13)} ${u.email}`));

  await User.deleteMany({});
  await Otp.deleteMany({});
  console.log('\n  Database is now empty.');

  if (process.argv.includes('--seed')) {
    console.log('  Re-seeding demo accounts…\n');
    await mongoose.disconnect();
    require('./seed.js');            // seed connects and disconnects itself
    return;
  }

  console.log('  Create accounts through the signup page.\n');
  await mongoose.disconnect();
})();
