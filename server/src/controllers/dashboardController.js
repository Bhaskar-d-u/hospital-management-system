/* Role-specific data. Each handler assumes authenticate+authorize already ran,
   so req.user exists and is the right role.

   The data is deliberately simple — the assignment is about who may reach
   these endpoints, not about the clinical features behind them. */

const User = require('../models/User');

async function doctorDashboard(req, res) {
  const patientCount = await User.countDocuments({ role: 'patient', status: 'active' });
  res.json({
    role: 'doctor',
    greeting: `Dr. ${req.user.name}`,
    specialization: req.user.specialization,
    stats: { patientsRegistered: patientCount, appointmentsToday: 6, pendingReports: 2 },
    todaysAppointments: [
      { time: '09:30', patient: 'Aarav Mehta', reason: 'Follow-up' },
      { time: '10:15', patient: 'Diya Sharma', reason: 'Chest pain' },
      { time: '11:00', patient: 'Kabir Rao', reason: 'Routine check' },
    ],
  });
}

async function receptionistDashboard(req, res) {
  const [patients, pendingStaff] = await Promise.all([
    User.countDocuments({ role: 'patient' }),
    User.countDocuments({ status: 'pending' }),
  ]);
  res.json({
    role: 'receptionist',
    greeting: req.user.name,
    employeeId: req.user.employeeId,
    stats: { registeredPatients: patients, staffAwaitingApproval: pendingStaff, deskQueue: 4 },
    queue: [
      { token: 'A-21', patient: 'Nisha Pillai', waitingFor: 'Cardiology' },
      { token: 'A-22', patient: 'Rehan Khan', waitingFor: 'Orthopedics' },
    ],
  });
}

async function patientDashboard(req, res) {
  res.json({
    role: 'patient',
    greeting: req.user.name,
    nextAppointment: { doctor: 'Dr. Priya Nair', specialization: 'Cardiology', when: 'Tomorrow, 09:30' },
    prescriptions: [
      { drug: 'Atorvastatin 10mg', schedule: 'Once at night', remaining: 12 },
      { drug: 'Metformin 500mg', schedule: 'Twice daily', remaining: 30 },
    ],
  });
}

/* Shared by doctor AND receptionist — proves authorize() takes several roles. */
async function staffDirectory(req, res) {
  const staff = await User.find({ role: { $in: ['doctor', 'receptionist'] }, status: 'active' })
    .select('name role specialization employeeId')
    .sort({ role: 1, name: 1 });
  res.json({ count: staff.length, staff, viewedBy: req.user.role });
}

module.exports = { doctorDashboard, receptionistDashboard, patientDashboard, staffDirectory };
