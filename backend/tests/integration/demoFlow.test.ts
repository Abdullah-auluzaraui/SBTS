import request from 'supertest';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import app from '../../src/app';

let mongo: MongoMemoryServer;
const login = (username: string, password = 'Aa1234') => request(app).post('/api/auth/login').send({ username, password });

beforeAll(async () => {
  mongo = await MongoMemoryServer.create();
  process.env.MONGO_URI = mongo.getUri('sbts_demo');
  process.env.DEMO_MODE = 'true';
  await mongoose.connect(process.env.MONGO_URI);
  await request(app).post('/api/demo/reset').expect(200);
}, 60000);

afterAll(async () => {
  delete process.env.DEMO_MODE;
  await mongoose.disconnect();
  await mongo.stop();
});

describe('تجربة الزائر في الديمو', () => {
  it('إعادة الضبط لا تُخرج من هو داخل، حتى أثناءها', async () => {
    const { token } = (await login('parent001')).body;
    const me = () => request(app).get('/api/profile/me').set('Authorization', `Bearer ${token}`);
    const before = (await me()).status;
    expect(before).toBe(200);
    const reset = Promise.all([request(app).post('/api/demo/reset'), request(app).post('/api/demo/reset')]);
    await new Promise((r) => setTimeout(r, 50));
    expect((await me()).status).toBe(200);
    expect((await reset).map((r) => r.status)).toEqual([200, 200]);
    expect((await me()).status).toBe(200);
  }, 60000);

  it('ولي الأمر يربط طالباً تجريبياً بالرمز الظاهر', async () => {
    const auth = { Authorization: `Bearer ${(await login('parent001')).body.token}` };
    const { nationalId, dob } = (await request(app).post('/api/demo/unlinked-student')).body;
    const asked = await request(app).post('/api/parents/link-request').set(auth).send({ nationalId, dob });
    expect(asked.body.mockOtp).toMatch(/^\d{6}$/);
    await request(app).post('/api/parents/link-verify').set(auth).send({ otp: asked.body.mockOtp, studentId: asked.body.studentId }).expect(200);
    // Taken now, so the next visitor gets another child
    expect((await request(app).post('/api/demo/unlinked-student')).body.nationalId).not.toBe(nationalId);
  }, 60000);

  it('يوقف تخمين كلمة المرور بعد 10 محاولات لنفس الحساب فقط', async () => {
    for (let i = 0; i < 10; i++) expect((await login('driver02', 'wrong')).status).toBe(400);
    expect((await login('driver02')).status).toBe(429);
    expect((await login('driver03')).status).toBe(200);
  }, 60000);
});
