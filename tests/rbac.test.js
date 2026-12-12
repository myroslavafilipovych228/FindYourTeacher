const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const app = require('../src/app');
const { pool } = require('../src/config/db');

let server;
let baseUrl;
let tokens = {};

async function login(uid, password) {
  const res = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ uid, password }),
  });
  const data = await res.json();
  return data.token;
}

describe('RBAC Access Matrix & Security Integration Tests', () => {
  before(async () => {
    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, resolve));
    const { port } = server.address();
    baseUrl = `http://127.0.0.1:${port}`;

    tokens.student = await login('stud01', 'Stud123!');
    tokens.teacher = await login('teach01', 'Teach123!');
    tokens.admin = await login('admin01', 'Admin123!');
  });

  after(async () => {
    await new Promise((resolve) => server.close(resolve));
    await pool.end();
  });

  it('1. Public endpoint /api/teachers returns 200 without token', async () => {
    const res = await fetch(`${baseUrl}/api/teachers`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.ok(Array.isArray(body.teachers));
  });

  it('2. Unauthenticated user gets 401 on protected /api/teachers/1', async () => {
    const res = await fetch(`${baseUrl}/api/teachers/1`);
    assert.equal(res.status, 401);
  });

  it('3. STUDENT can view teacher details (teachers:read_details -> 200)', async () => {
    const res = await fetch(`${baseUrl}/api/teachers/1`, {
      headers: { Authorization: `Bearer ${tokens.student}` },
    });
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.teacher.id, 1);
  });

  it('4. STUDENT is forbidden to list all requests (missing requests:read_all -> 403)', async () => {
    const res = await fetch(`${baseUrl}/api/requests`, {
      headers: { Authorization: `Bearer ${tokens.student}` },
    });
    assert.equal(res.status, 403);
  });

  it('5. STUDENT is forbidden to decide on requests (missing requests:decide -> 403)', async () => {
    const res = await fetch(`${baseUrl}/api/requests/1/decision`, {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${tokens.student}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ decision: 'ACCEPTED' }),
    });
    assert.equal(res.status, 403);
  });

  it('6. TEACHER is forbidden to confirm requests (missing requests:confirm -> 403)', async () => {
    const res = await fetch(`${baseUrl}/api/requests/1/confirm`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${tokens.teacher}` },
    });
    assert.equal(res.status, 403);
  });

  it('7. ADMIN can read all requests (requests:read_all -> 200)', async () => {
    const res = await fetch(`${baseUrl}/api/requests`, {
      headers: { Authorization: `Bearer ${tokens.admin}` },
    });
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.ok(Array.isArray(body.requests));
  });
});