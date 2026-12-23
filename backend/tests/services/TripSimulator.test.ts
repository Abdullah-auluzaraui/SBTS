import mongoose from 'mongoose';
import { connectTestDb, clearTestDb, closeTestDb } from '../setupDb';
import { TripService } from '../../src/services/TripService';
import { step } from '../../src/services/TripSimulator';
import { distanceToSegment } from '../../src/utils/geoUtils';
import '../../src/models/School';
import Bus from '../../src/models/Bus';
import Student from '../../src/models/Student';
import Trip from '../../src/models/Trip';
import Attendance from '../../src/models/Attendance';
import Notification from '../../src/models/Notification';

jest.mock('../../src/utils/socket', () => ({
  getIO: jest.fn(() => ({ to: jest.fn().mockReturnThis(), emit: jest.fn() }))
}));
jest.mock('../../src/utils/FCMService', () => ({ sendPush: jest.fn() }));

const school = new mongoose.Types.ObjectId();
const driver = new mongoose.Types.ObjectId();
const parentId = new mongoose.Types.ObjectId();
const S = String(school), D = String(driver);
// 21 points going north, about 111 m apart
const route = Array.from({ length: 21 }, (_, i) => ({ lat: 24.7 + i * 0.001, lng: 46.7 }));
let bus: any;
let onRoute: any;
let offRoute: any;

const addStudent = (n: number, lng: number, lat: number) => Student.create({
  name: `طالب ${n}`, normalizedName: `طالب ${n}`, studentId: `S26${n}`, school, assignedBus: bus._id, parentId,
  nationalId: `enc${n}`, dob: new Date('2015-01-01'), location: { type: 'Point', coordinates: [lng, lat] }
});
const events = async (tripType: string) =>
  (await Attendance.find({ tripType: tripType as 'to_school' }).lean()).map((a) => `${a.student}:${a.event}`).sort();
const mark = (student: any, event: string, tripType = 'to_school') =>
  TripService.markManualAttendance(S, D, { studentId: String(student._id), busId: String(bus._id), event, tripType });
const undo = (student: any, event: string) =>
  TripService.undoManualAttendance(S, D, { studentId: String(student._id), busId: String(bus._id), event, tripType: 'to_school' });
const settle = () => new Promise((r) => setTimeout(r, 100));

beforeAll(connectTestDb, 60000);
afterAll(closeTestDb);
beforeEach(async () => {
  await clearTestDb();
  bus = await Bus.create({ school, busId: 'BUS-1', capacity: 20, driver, isActive: true });
  onRoute = await addStudent(1, 46.7002, 24.7025); // 20 m off the line, between two points
  offRoute = await addStudent(2, 46.71, 24.71); // about 1 km away
});

describe('الرحلة المحاكاة على الخادم', () => {
  it('تقيس المسافة إلى الخط لا إلى النقاط', () => {
    const d = distanceToSegment({ lat: 24.7025, lng: 46.7002 }, route[2], route[3]);
    expect(d).toBeGreaterThan(15);
    expect(d).toBeLessThan(25);
  });

  it('تُصعد من تمر به، والباقي عند النهاية، وتحفظ تقدمها', async () => {
    const { tripId } = await TripService.startTrip(S, D, route, 'to_school');
    expect(await step(String(tripId), 1)).toBe(true);
    expect(await events('to_school')).toEqual([`${onRoute._id}:boarding`]);
    expect((await Trip.findById(tripId))!.simIndex).toBe(5);

    expect(await step(String(tripId), 10)).toBe(false);
    expect(await events('to_school')).toHaveLength(2);
    await expect(TripService.endTrip(S, D, 'to_school')).resolves.toMatchObject({ success: true });
    expect(await step(String(tripId), 10)).toBe(false); // a finished trip never moves again
  });

  it('العودة تُنزل من صعد فقط', async () => {
    await mark(onRoute, 'boarding', 'to_home');
    await mark(offRoute, 'no_board', 'to_home');
    const { tripId } = await TripService.startTrip(S, D, route, 'to_home');
    await expect(TripService.endTrip(S, D, 'to_home')).rejects.toMatchObject({ statusCode: 409 });
    while (await step(String(tripId), 10));
    expect(await events('to_home')).toEqual([`${onRoute._id}:arrived_home`, `${onRoute._id}:boarding`, `${offRoute._id}:no_board`].sort());
    await expect(TripService.endTrip(S, D, 'to_home')).resolves.toMatchObject({ success: true });
  });
});

describe('تسجيل الحالة والتراجع عنها', () => {
  it('لا يُكرر إشعار ولي الأمر لنفس الحالة، والتراجع يحذفه', async () => {
    await mark(onRoute, 'boarding');
    await mark(onRoute, 'boarding');
    await settle();
    expect(await Notification.countDocuments()).toBe(1);

    await undo(onRoute, 'boarding');
    expect(await Notification.countDocuments()).toBe(0);
    expect(await Attendance.countDocuments()).toBe(0);
  });

  it('لا تراجع بعد انتهاء الرحلة', async () => {
    await TripService.startTrip(S, D, route, 'to_school');
    await mark(onRoute, 'boarding');
    await mark(offRoute, 'no_board');
    await TripService.endTrip(S, D, 'to_school');
    await expect(undo(onRoute, 'boarding')).rejects.toMatchObject({ message: 'TRIP_ALREADY_COMPLETED' });
  });
});

describe('أيام ورحلات سابقة', () => {
  it('رحلة منسية من أمس تُغلق ولا تستقبل المواقع', async () => {
    const old = await Trip.create({ school, bus: bus._id, driver, tripType: 'to_school', status: 'active', routePath: route, startedAt: new Date(Date.now() - 26 * 3600e3) });
    await expect(TripService.updateTripLocation(S, D, 24.7, 46.7)).rejects.toMatchObject({ statusCode: 404 });
    await TripService.startTrip(S, D, route, 'to_school');
    expect((await Trip.findById(old._id))!.status).toBe('completed');
  });

  it('إعادة الرحلة المكتملة متاحة في الديمو فقط', async () => {
    await expect(TripService.restartDemoTrip(S, D, 'to_school')).rejects.toMatchObject({ statusCode: 403 });
    process.env.DEMO_MODE = 'true';
    try {
      await TripService.startTrip(S, D, route, 'to_school');
      await mark(onRoute, 'boarding');
      await TripService.restartDemoTrip(S, D, 'to_school'); // still running: left alone
      expect(await Attendance.countDocuments()).toBe(1);
      await mark(offRoute, 'no_board');
      await TripService.endTrip(S, D, 'to_school');
      await TripService.restartDemoTrip(S, D, 'to_school');
      expect(await Attendance.countDocuments()).toBe(0);
      await expect(TripService.startTrip(S, D, route, 'to_school')).resolves.toMatchObject({ resumed: false });
    } finally {
      delete process.env.DEMO_MODE;
    }
  });
});
