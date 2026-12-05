// Session revocation: logout-all, the set-password path, and tokens issued before tokenVersion.
// Uses a throwaway embedded MongoDB, never your real database.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const os = require('os');
const fs = require('fs');
const path = require('path');
const jwt = require('jsonwebtoken');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ghumo-sessions-'));
process.env.MONGODB_URI = '';
process.env.EMBEDDED_DB_PATH = tmp;
process.env.JWT_SECRET = 'sessions-test-secret';
process.env.UPLOAD_DIR = path.join(tmp, 'uploads');
process.env.LOG_REQUESTS = 'false';
delete process.env.ANTHROPIC_API_KEY;
delete process.env.OPENAI_API_KEY;
delete process.env.AI_PROVIDER;

const { connectDB, disconnectDB } = require('../src/config/db');
const { bumpTokenVersion } = require('../src/services/sessions');
const app = require('../src/app');

let server;
let base;

function client() {
  let cookie = '';
  const call = async (method, url, body, token) => {
    const headers = { 'content-type': 'application/json' };
    if (cookie) headers.cookie = cookie;
    if (token) headers.authorization = `Bearer ${token}`;
    const res = await fetch(base + url, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
    });
    const set = res.headers.get('set-cookie');
    if (set) cookie = set.split(';')[0];
    const text = await res.text();
    let json; try { json = JSON.parse(text); } catch { json = text; }
    return { status: res.status, body: json, data: json && json.data };
  };
  return {
    get: (u, token) => call('GET', u, undefined, token),
    post: (u, b, token) => call('POST', u, b || {}, token),
    login: (email, password) => call('POST', '/api/auth/login', { email, password }),
  };
}

const PASSWORD = 'password12345';
let seq = 0;
const newEmail = () => `sessions-${process.pid}-${Date.now()}-${seq += 1}@example.com`;

before(async () => {
  await connectDB();
  server = app.listen(0);
  base = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  server?.close();
  await disconnectDB();
  fs.rmSync(tmp, { recursive: true, force: true });
});

test('logout-all ends every existing session, including other browsers', async () => {
  const email = newEmail();
  const first = client();
  const registered = await first.post('/api/auth/register', { name: 'Session Tester', email, password: PASSWORD });
  assert.equal(registered.status, 201);

  const second = client();
  assert.equal((await second.login(email, PASSWORD)).status, 200);

  assert.equal((await first.get('/api/auth/me')).data.email, email);
  assert.equal((await second.get('/api/auth/me')).data.email, email);
  assert.equal((await second.get('/api/bookings/mine')).status, 200);

  const out = await first.post('/api/auth/logout-all');
  assert.equal(out.status, 200);

  assert.equal((await first.get('/api/auth/me')).data, null, 'the browser that signed out is signed out');
  assert.equal((await second.get('/api/auth/me')).data, null, 'the other browser lost its token too');
  assert.equal((await second.get('/api/bookings/mine')).status, 401, 'verifyToken rejects the old token');
});

test('a token without v works at version 0, then fails after the set-password bump', async () => {
  const email = newEmail();
  const owner = client();
  const registered = await owner.post('/api/auth/register', { name: 'Legacy Token Tester', email, password: PASSWORD });
  assert.equal(registered.status, 201);

  // Simulates a token issued by a deploy that predates tokenVersion.
  const legacy = jwt.sign({ id: registered.data._id }, process.env.JWT_SECRET, { expiresIn: '7d' });
  const reader = client();
  assert.equal((await reader.get('/api/auth/me', legacy)).data.email, email);
  assert.equal((await reader.get('/api/bookings/mine', legacy)).status, 200);

  // The password script calls the same helper after saving the new password.
  await bumpTokenVersion(registered.data._id);

  assert.equal((await reader.get('/api/auth/me', legacy)).data, null);
  assert.equal((await reader.get('/api/bookings/mine', legacy)).status, 401);
});

test('normal logout leaves other sessions signed in', async () => {
  const email = newEmail();
  const first = client();
  await first.post('/api/auth/register', { name: 'Normal Logout Tester', email, password: PASSWORD });
  const second = client();
  await second.login(email, PASSWORD);

  assert.equal((await first.post('/api/auth/logout')).status, 200);
  assert.equal((await first.get('/api/auth/me')).data, null);
  assert.equal((await second.get('/api/auth/me')).data.email, email);
  assert.equal((await second.get('/api/bookings/mine')).status, 200);
});
