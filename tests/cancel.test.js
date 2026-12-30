import assert from 'node:assert/strict';
import {test} from 'node:test';
import {startTestServer} from './support/app-server.js';

// Giờ cố định cho cả bộ test: máy chủ đọc TEST_NOW khi NODE_ENV=test.
// Mọi test tự mở máy chủ + CSDL tạm riêng nên chạy riêng hay chạy cả bộ đều như nhau.
const TEST_NOW = '2026-01-05T09:00:00';

async function openApp(t) {
  const app = await startTestServer({NODE_ENV: 'test', TEST_NOW});
  t.after(() => app.stop());
  return app;
}

const bookAt = (app, startTime) =>
  app.book({date: '2026-01-05', startTime, endTime: '10:00', title: 'Họp thử'});

async function cancelFirst(app) {
  const target = (await app.listBookings()).find((item) => item.title === 'Họp thử');
  assert.ok(target, 'phải tìm thấy lịch vừa đặt');
  return app.api(`/api/bookings/${target.id}/cancel`, 'PATCH', {scope: 'single'});
}

test('S1: đặt lịch cho buổi họp sắp tới', async (t) => {
  const app = await openApp(t);
  const response = await bookAt(app, '09:01');
  assert.equal(response.status, 201);
});

test('S2: hủy được lịch chưa bắt đầu', async (t) => {
  const app = await openApp(t);
  assert.equal((await bookAt(app, '09:01')).status, 201);
  const response = await cancelFirst(app);
  assert.equal(response.status, 200);
  const saved = (await app.listBookings()).find((item) => item.title === 'Họp thử');
  assert.equal(saved.status, 'cancelled');
});

test('S3: khung giờ đã hủy đặt lại được', async (t) => {
  const app = await openApp(t);
  assert.equal((await bookAt(app, '09:01')).status, 201);
  assert.equal((await cancelFirst(app)).status, 200);
  const response = await bookAt(app, '09:01');
  assert.equal(response.status, 201);
});

test('S4: hủy lịch đã qua bị từ chối', async (t) => {
  const app = await openApp(t);
  await app.book({date: '2020-03-02', title: 'Đã qua'});
  const target = (await app.listBookings()).find((item) => item.title === 'Đã qua');
  const response = await app.api(`/api/bookings/${target.id}/cancel`, 'PATCH', {scope: 'single'});
  assert.equal(response.status, 409);
  const saved = (await app.listBookings()).find((item) => item.id === target.id);
  assert.equal(saved.status, 'booked');
});

test('S5: hủy lịch đúng lúc bắt đầu bị từ chối', async (t) => {
  const app = await openApp(t);
  assert.equal((await bookAt(app, '09:00')).status, 201);
  const response = await cancelFirst(app);
  assert.equal(response.status, 409);
  const saved = (await app.listBookings()).find((item) => item.title === 'Họp thử');
  assert.equal(saved.status, 'booked');
});
