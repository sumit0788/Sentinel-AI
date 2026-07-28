import dotenv from 'dotenv';
import { Pool } from 'pg';

dotenv.config();
const poolOptions = {
  host: String(process.env.DB_HOST || 'localhost'),
  port: Number(process.env.DB_PORT || 5432),
  database: String(process.env.DB_NAME || 'sentinel_ai'),
  user: String(process.env.DB_USER || 'postgres'),
  max: 10,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 2000
};
if (process.env.DB_PASSWORD !== undefined && process.env.DB_PASSWORD !== '') {
  poolOptions.password = String(process.env.DB_PASSWORD);
}
console.log('poolOptions', poolOptions);
const pool = new Pool(poolOptions);
console.log('pool.options', pool.options);
try {
  const res = await pool.query('SELECT 1');
  console.log('query result', res.rows);
} catch (err) {
  console.error('query error', err);
}
await pool.end();
