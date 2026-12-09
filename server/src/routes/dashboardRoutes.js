/* Requirement 11, in five lines.

   Read any route below as a sentence:
     "GET /doctor — first authenticate, then allow only doctors, then run the handler."
   A receptionist's token reaching /api/dashboard/doctor stops at authorize()
   with a 403 and never touches the controller. */

const express = require('express');
const { authenticate, authorize } = require('../middleware/auth');
const {
  doctorDashboard, receptionistDashboard, patientDashboard, staffDirectory,
} = require('../controllers/dashboardController');

const router = express.Router();

// Every route past this line needs a valid token.
router.use(authenticate);

router.get('/doctor', authorize('doctor'), doctorDashboard);
router.get('/receptionist', authorize('receptionist'), receptionistDashboard);
router.get('/patient', authorize('patient'), patientDashboard);

// Two roles allowed, patients not.
router.get('/staff-directory', authorize('doctor', 'receptionist'), staffDirectory);

module.exports = router;
