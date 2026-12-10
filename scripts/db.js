// scripts/db.js — найпростіший "мігратор".
// Використання: node scripts/db.js migrate | node scripts/db.js seed
require('dotenv').config({ quiet: true });
const fs = require('fs');
const path = require('path');
const { Client } = require('pg');

async function run(command) {
  const client = new Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  try {
    if (command === 'migrate') {
      await client.query(`CREATE TABLE IF NOT EXISTS schema_migrations (
        name TEXT PRIMARY KEY, applied_at TIMESTAMPTZ NOT NULL DEFAULT now())`);
      const dir = path.join(__dirname, '..', 'db', 'migrations');
      const files = fs.readdirSync(dir).filter((f) => f.endsWith('.sql')).sort();
      for (const file of files) {
        const done = await client.query('SELECT 1 FROM schema_migrations WHERE name = $1', [file]);
        if (done.rowCount) continue;
        console.log(`-> applying ${file}`);
        await client.query('BEGIN');
        await client.query(fs.readFileSync(path.join(dir, file), 'utf8'));
        await client.query('INSERT INTO schema_migrations (name) VALUES ($1)', [file]);
        await client.query('COMMIT');
      }
      console.log('Migrations done');
    } else if (command === 'seed') {
      const dir = path.join(__dirname, '..', 'db', 'seeds');
      for (const file of fs.readdirSync(dir).filter((f) => f.endsWith('.sql')).sort()) {
        console.log(`-> seeding ${file}`);
        await client.query(fs.readFileSync(path.join(dir, file), 'utf8'));
      }
      console.log('Seed done');
    } else {
      console.log('Usage: node scripts/db.js <migrate | seed>');
    }
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    console.error('DB script failed:', err.message);
    process.exitCode = 1;
  } finally {
    await client.end();
  }
}

run(process.argv[2]);