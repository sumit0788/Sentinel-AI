import { Pool } from 'pg';
import { isProduction } from './env.js';

// A hosted database gives one DATABASE_URL. The separate DB_* settings work too.
const poolOptions = {
  ...(process.env.DATABASE_URL
    ? { connectionString: process.env.DATABASE_URL }
    : {
        host: String(process.env.DB_HOST || 'localhost'),
        port: Number(process.env.DB_PORT || 5432),
        database: String(process.env.DB_NAME || 'sentinel_ai'),
        user: String(process.env.DB_USER || 'postgres')
      }),
  max: 10,
  idleTimeoutMillis: 30000,
  // A hosted database may need a few seconds to wake up.
  connectionTimeoutMillis: isProduction ? 15000 : 2000
};

// Encrypted, and the server's certificate is checked. DB_SSL_CA is only for
// providers that sign with their own authority.
if (process.env.DB_SSL === 'true') {
  poolOptions.ssl = { rejectUnauthorized: true };
  if (process.env.DB_SSL_CA) poolOptions.ssl.ca = process.env.DB_SSL_CA.replace(/\\n/g, '\n');
}

if (!process.env.DATABASE_URL && process.env.DB_PASSWORD !== undefined && process.env.DB_PASSWORD !== '') {
  poolOptions.password = String(process.env.DB_PASSWORD);
}

const pool = new Pool(poolOptions);
// Hosted databases close idle connections. Without a listener that ends the process.
pool.on('error', (error) => console.error('Idle database connection closed:', error.message));

let useFallback = false;
const fallbackUsers = [];
let nextUserId = 1;

function cloneUser(user) {
  return JSON.parse(JSON.stringify(user));
}

function normalizeUserRow(row) {
  if (!row) return null;
  return {
    ...row,
    id: row.id != null ? Number(row.id) : undefined,
    is_verified: Boolean(row.is_verified),
    created_at: row.created_at || new Date().toISOString(),
    updated_at: row.updated_at || new Date().toISOString()
  };
}

function fallbackFindUser(predicate) {
  return fallbackUsers.find(predicate) || null;
}

function fallbackQuery(sql, params = []) {
  const normalizedSql = sql.trim().replace(/\s+/g, ' ').toLowerCase();

  if (normalizedSql.startsWith('select') && normalizedSql.includes('from users')) {
    if (normalizedSql.includes('where email = $1')) {
      const user = fallbackFindUser((user) => String(user.email).toLowerCase() === String(params[0]).toLowerCase());
      return { rows: user ? [cloneUser(user)] : [] };
    }
    if (normalizedSql.includes('where id = $1')) {
      const user = fallbackFindUser((user) => String(user.id) === String(params[0]));
      return { rows: user ? [cloneUser(user)] : [] };
    }
    if (normalizedSql.includes('where google_id = $1')) {
      const user = fallbackFindUser((user) => String(user.google_id) === String(params[0]));
      return { rows: user ? [cloneUser(user)] : [] };
    }
    if (normalizedSql.includes('where github_id = $1')) {
      const user = fallbackFindUser((user) => String(user.github_id) === String(params[0]));
      return { rows: user ? [cloneUser(user)] : [] };
    }
  }

  if (normalizedSql.startsWith('insert into users')) {
    const now = new Date().toISOString();
    let user;

    if (normalizedSql.includes('google_id') && normalizedSql.includes('provider') && !normalizedSql.includes('github_id')) {
      const [name, email, password, google_id, provider, picture, role, is_verified] = params;
      user = {
        id: nextUserId++,
        name: String(name || 'operator'),
        email: String(email || '').toLowerCase(),
        password: password || null,
        google_id: google_id || null,
        github_id: null,
        provider: provider || null,
        picture: picture || null,
        role: role || 'viewer',
        is_verified: Boolean(is_verified),
        created_at: now,
        updated_at: now
      };
    } else if (normalizedSql.includes('github_id') && normalizedSql.includes('provider') && !normalizedSql.includes('google_id')) {
      const [name, email, password, github_id, provider, picture, role, is_verified] = params;
      user = {
        id: nextUserId++,
        name: String(name || 'operator'),
        email: String(email || '').toLowerCase(),
        password: password || null,
        google_id: null,
        github_id: github_id || null,
        provider: provider || null,
        picture: picture || null,
        role: role || 'viewer',
        is_verified: Boolean(is_verified),
        created_at: now,
        updated_at: now
      };
    } else {
      const [name, email, password, provider, role, is_verified] = params;
      user = {
        id: nextUserId++,
        name: String(name || 'operator'),
        email: String(email || '').toLowerCase(),
        password: password || null,
        google_id: null,
        github_id: null,
        provider: provider || null,
        picture: null,
        role: role || 'viewer',
        is_verified: Boolean(is_verified),
        created_at: now,
        updated_at: now
      };
    }

    fallbackUsers.push(user);
    return { rows: [cloneUser(user)] };
  }

  if (normalizedSql.startsWith('update users')) {
    const id = String(params[params.length - 1]);
    const user = fallbackFindUser((item) => String(item.id) === id);
    if (!user) {
      return { rows: [] };
    }

    if (normalizedSql.includes('set google_id = $1')) {
      user.google_id = params[0] || user.google_id;
      user.provider = params[1] || user.provider;
      user.picture = params[2] || user.picture;
      user.is_verified = Boolean(params[3]);
    }

    if (normalizedSql.includes('set github_id = $1')) {
      user.github_id = params[0] || user.github_id;
      user.provider = params[1] || user.provider;
      user.picture = params[2] || user.picture;
      user.is_verified = Boolean(params[3]);
    }

    if (normalizedSql.includes('set password = $1')) {
      user.password = params[0] || user.password;
      user.provider = params[1] || user.provider;
      user.is_verified = true;
    }

    user.updated_at = new Date().toISOString();
    return { rows: [cloneUser(user)] };
  }

  return { rows: [] };
}

async function tryPoolQuery(sql, params) {
  try {
    return await pool.query(sql, params);
  } catch (error) {
    // In production accounts must never move to memory, where a restart loses them.
    // An error with a severity came from a working database, for example a duplicate email.
    if (isProduction || error.severity) throw error;
    if (!useFallback) {
      useFallback = true;
      console.warn('PostgreSQL unavailable, falling back to in-memory user storage:', error.message);
    }
    return fallbackQuery(sql, params);
  }
}

export async function ensureUsersTable() {
  if (useFallback) return;

  try {
    await pool.query('SELECT 1');
    await pool.query(`
      CREATE TABLE IF NOT EXISTS users (
        id SERIAL PRIMARY KEY,
        name TEXT NOT NULL,
        email TEXT UNIQUE NOT NULL,
        password TEXT,
        google_id TEXT UNIQUE,
        github_id TEXT UNIQUE,
        provider TEXT,
        picture TEXT,
        role TEXT NOT NULL DEFAULT 'viewer',
        is_verified BOOLEAN NOT NULL DEFAULT false,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);

    await pool.query(`
      ALTER TABLE users
        ADD COLUMN IF NOT EXISTS google_id TEXT UNIQUE,
        ADD COLUMN IF NOT EXISTS github_id TEXT UNIQUE,
        ADD COLUMN IF NOT EXISTS provider TEXT,
        ADD COLUMN IF NOT EXISTS picture TEXT,
        ADD COLUMN IF NOT EXISTS role TEXT NOT NULL DEFAULT 'viewer',
        ADD COLUMN IF NOT EXISTS is_verified BOOLEAN NOT NULL DEFAULT false,
        ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
    `);

    await pool.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS users_email_unique_idx ON users (LOWER(email));
    `);

    await pool.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS users_google_id_unique_idx ON users (google_id)
      WHERE google_id IS NOT NULL;
    `);

    await pool.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS users_github_id_unique_idx ON users (github_id)
      WHERE github_id IS NOT NULL;
    `);
  } catch (error) {
    if (isProduction) throw error;
    useFallback = true;
    console.warn('PostgreSQL unavailable, falling back to in-memory user storage:', error.message);
  }
}

// Asks the database itself, for the readiness check.
export async function pingDatabase() {
  if (useFallback) return false;
  try {
    await pool.query('SELECT 1');
    return true;
  } catch (error) {
    console.error('Database check failed:', error.message);
    return false;
  }
}

export async function query(sql, params) {
  if (useFallback) {
    return fallbackQuery(sql, params);
  }
  return tryPoolQuery(sql, params);
}

export function isDatabaseConnected() {
  return !useFallback;
}

export default {
  query,
  isDatabaseConnected
};
