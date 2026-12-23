import Trip from '../models/Trip';
import { TripService } from './TripService';
import { getIO } from '../utils/socket';
import { distanceToSegment } from '../utils/geoUtils';

const TICK_MS = 1500;
const POINTS_PER_TICK: Record<number, number> = { 1: 5, 5: 15, 10: 30 };
const STOP_RADIUS_M = 45;

interface Sim { speed: number; timer: NodeJS.Timeout }

// shortcut: timers live in this process, move them to a shared queue when the backend runs on more than one instance
const sims = new Map<string, Sim>();

/** Speed of a drive in progress, or null when paused. */
export const speedOf = (tripId: string): number | null => sims.get(tripId)?.speed ?? null;

/** Starts, pauses or changes the speed of the simulated drive. It keeps going when the driver leaves the page. */
export const control = async (schoolId: string, driverId: string, running: boolean, speed: number): Promise<void> => {
  const trip = await TripService.driverTrip(schoolId, driverId);
  const id = String(trip._id);
  const validSpeed = POINTS_PER_TICK[speed] ? speed : 1;
  const current = sims.get(id);

  if (!running) {
    clearTimeout(current?.timer);
    sims.delete(id);
  } else if (current) {
    current.speed = validSpeed;
  } else {
    const sim = { speed: validSpeed } as Sim;
    const loop = async () => {
      const more = await step(id, sim.speed).catch((err) => { console.error('[TripSimulator] step failed, retrying:', err); return true; });
      if (sims.get(id) !== sim) return; // paused, or replaced by a newer drive
      if (more) sim.timer = setTimeout(loop, TICK_MS);
      else sims.delete(id);
    };
    sims.set(id, sim);
    sim.timer = setTimeout(loop, 0);
  }
};

/** One move along the route. Returns false once there is nothing left to drive. */
export const step = async (tripId: string, speed: number): Promise<boolean> => {
  const trip = await Trip.findOne({ _id: tripId, status: 'active' });
  if (!trip?.routePath.length) return false;

  const last = trip.routePath.length - 1;
  const from = Math.min(trip.simIndex, last);
  const to = Math.min(from + POINTS_PER_TICK[speed], last);
  const { lat, lng } = trip.routePath[to];

  trip.simIndex = to;
  await TripService.moveBus(trip, lat, lng);

  const passed = trip.routePath.slice(from, to + 1);
  const located = (await TripService.unresolvedStudents(trip)).filter((s) => s.location?.coordinates?.[0]);
  // Roads do not always reach the door, so whoever is left at the last point counts as reached
  const reached = to === last ? located : located.filter((s) => {
    const [sLng, sLat] = s.location.coordinates;
    return passed.some((p, i) => distanceToSegment({ lat: sLat, lng: sLng }, passed[Math.max(0, i - 1)], p) <= STOP_RADIUS_M);
  });

  for (const student of reached) {
    await TripService.markManualAttendance(String(trip.school), String(trip.driver), {
      studentId: String(student._id),
      busId: String(trip.bus),
      event: trip.tripType === 'to_home' ? 'arrived_home' : 'boarding',
      tripType: trip.tripType || 'to_school',
      recordedBy: 'NFC'
    });
  }

  getIO().to(`driver_${trip.driver}`).emit('trip:sim', { tripId, index: to, speed: to === last ? null : speedOf(tripId) });
  return to < last;
};
