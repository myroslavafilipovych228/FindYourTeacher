const autocannon = require('autocannon');
const http = require('node:http');
const app = require('../src/app');
const { pool } = require('../src/config/db');

async function run() {
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, resolve));
  const { port } = server.address();
  const url = `http://127.0.0.1:${port}/api/teachers`;

  console.log(`Running load test against ${url} (10s, 20 connections)...`);
  const result = await autocannon({
    url,
    connections: 20,
    duration: 10,
  });

  console.log(autocannon.printResult(result));
  await new Promise((resolve) => server.close(resolve));
  await pool.end();

  if (result['5xx'] > 0) {
    console.error('Load test failed: 5xx responses detected');
    process.exit(1);
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});