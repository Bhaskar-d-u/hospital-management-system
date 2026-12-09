/* Creates one account per role so there is something to demonstrate.
   Run: npm run seed */
require('dotenv').config();
const mongoose = require('mongoose');
const { connectDB } = require('../config/db');
const User = require('../models/User');

const PEOPLE = [
  { name: 'Priya Nair', email: 'doctor@hospital.test', password: 'Doctor@123',
    role: 'doctor', specialization: 'Cardiology', licenseNumber: 'MH-DOC-20481', status: 'active' },
  { name: 'Rohan Desai', email: 'reception@hospital.test', password: 'Reception@123',
    role: 'receptionist', employeeId: 'EMP-3391', status: 'active' },
  { name: 'Aarav Mehta', email: 'patient@hospital.test', password: 'Patient@123',
    role: 'patient', phone: '+91 90000 00000', status: 'active' },
  // deliberately left pending, to demonstrate requirement 14
  { name: 'Imran Qureshi', email: 'pending.doctor@hospital.test', password: 'Doctor@123',
    role: 'doctor', specialization: 'Pediatrics', licenseNumber: 'MH-DOC-55512', status: 'pending' },
];

(async () => {
  await connectDB(process.env.MONGODB_URI);
  for (const p of PEOPLE) {
    const { password, ...rest } = p;
    await User.deleteOne({ email: p.email });
    const u = await User.create({ ...rest, passwordHash: await User.hashPassword(password) });
    console.log(`  ${u.status === 'active' ? '✓' : '·'} ${u.role.padEnd(13)} ${u.email}  (${u.status})`);
  }
  console.log('\nPasswords: Doctor@123 / Reception@123 / Patient@123\n');
  await mongoose.disconnect();
})();
