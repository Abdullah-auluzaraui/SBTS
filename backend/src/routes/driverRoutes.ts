import express from 'express';
import authMiddleware from '../middleware/authMiddleware';
import roleMiddleware from '../middleware/roleMiddleware';
import tenantMiddleware from '../middleware/tenantMiddleware';
import { 
  getDriverDashboardData, 
  markManualAttendance, 
  undoManualAttendance, 
  startTrip, 
  endTrip, 
  getTodayStatus, 
  updateTripLocation, 
  setManualTarget,
  simulateTrip,
  restartDemoTrip
} from '../controllers/driverController';

const router = express.Router();

// All driver routes require auth + driver role + tenant scoping
router.use(authMiddleware, roleMiddleware(['driver']), tenantMiddleware);

// GET /api/driver/me - Fetch dashboard data
router.get('/me', getDriverDashboardData);

// POST /api/driver/attendance/manual - Mark student attendance manually
router.post('/attendance/manual', markManualAttendance);

// DELETE /api/driver/attendance/manual - Undo one recorded status while the trip is open
router.delete('/attendance/manual', undoManualAttendance);

// GET /api/driver/trip/today-status - Returns today's trip states for lock/resume logic
router.get('/trip/today-status', getTodayStatus);

// POST /api/driver/trip/start - Save active trip route to DB
router.post('/trip/start', startTrip);

// POST /api/driver/trip/end - Mark active trip as completed
router.post('/trip/end', endTrip);

// POST /api/driver/trip/simulate - Run or pause the simulated drive on the server
router.post('/trip/simulate', simulateTrip);

// POST /api/driver/trip/restart - Demo only: clear a finished trip so the next visitor can run it
router.post('/trip/restart', restartDemoTrip);

// PATCH /api/driver/trip/location - Update live bus position
router.patch('/trip/location', updateTripLocation);

// PATCH /api/driver/trip/target - Manually override the current target student
router.patch('/trip/target', setManualTarget);

export default router;
