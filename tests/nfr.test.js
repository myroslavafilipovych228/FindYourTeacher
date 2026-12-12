const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const app = require('../src/app');
const { pool } = require('../src/config/db');

let server;
let baseUrl;

describe('Phase 3: OpenAPI Docs, Security & NFR Tests', () => {
  before(async () => {
    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, resolve));
    const { port } = server.address();
    baseUrl = `http://127.0.0.1:${port}`;
  });

  after(async () => {
    await new Promise((resolve) => server.close(resolve));
    await pool.end();
  });

  it('1. Swagger UI is accessible at /api/docs/', async () => {
    const res = await fetch(`${baseUrl}/api/docs/`);
    assert.equal(res.status, 200);
    const html = await res.text();
    assert.ok(html.includes('Swagger UI'));
  });

  it('2. LDAP injection payload is safely rejected with 401', async () => {
    const res = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ uid: '*)(uid=*))(|(uid=*', password: 'wrong' }),
    });
    assert.equal(res.status, 401);
  });

  it('3. SQL injection in teacher ID param is rejected without 500 error', async () => {
    const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ uid: 'stud01', password: 'Stud123!' }),
    });
    const { token } = await loginRes.json();

    const res = await fetch(`${baseUrl}/api/teachers/1 OR 1=1`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.notEqual(res.status, 500);
  });

  it('4. Public catalog /api/teachers responds within 200ms (NFR-01)', async () => {
    const start = performance.now();
    const res = await fetch(`${baseUrl}/api/teachers`);
    const elapsed = performance.now() - start;
    assert.equal(res.status, 200);
    assert.ok(elapsed < 200, `Response too slow: ${elapsed.toFixed(2)}ms`);
  });
});