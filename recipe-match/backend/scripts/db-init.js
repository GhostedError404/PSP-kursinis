import 'dotenv/config';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import mysql from 'mysql2/promise';
import { loadConfig } from '../src/config/env.js';
import { initPlan } from '../src/db/initPlan.js';

const { db, demoMode } = loadConfig();
const ifEmpty = process.argv.includes('--if-empty');
const dir = process.env.DATABASE_DIR ?? fileURLToPath(new URL('../../database/', import.meta.url));

const conn = await mysql.createConnection({
  host: db.host,
  port: db.port,
  user: db.user,
  password: db.password,
  ssl: db.ssl ? { rejectUnauthorized: false } : undefined,
  multipleStatements: true,
  charset: 'utf8mb4',
});

try {
  await conn.query(
    `CREATE DATABASE IF NOT EXISTS \`${db.database}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`
  );
  await conn.query(`USE \`${db.database}\``);

  const [rows] = await conn.query("SHOW TABLES LIKE 'households'");
  const plan = initPlan({
    demoMode,
    alreadyInitialised: rows.length > 0,
    ifEmpty,
    migrations: readdirSync(`${dir}/migrations`),
  });
  if (plan.skippedBase) console.log('DB already initialised – skipping base schema and data.');
  for (const file of plan.files) {
    await conn.query(readFileSync(`${dir}/${file}`, 'utf8'));
    console.log(`Executed: ${file}`);
  }
} finally {
  await conn.end();
}
