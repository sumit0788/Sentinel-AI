import dotenv from "dotenv";
import pg from "pg";

dotenv.config();

const { Pool } = pg;

const pool = new Pool({
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT || 5432),
  database: process.env.DB_NAME,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  ssl: process.env.DB_SSL === "true" ? { rejectUnauthorized: false } : undefined
});

let connected = false;

function toNumber(value, fallback = 0) {
  if (value === null || value === undefined) return fallback;
  return Number(value);
}

function rowToSnapshot(row, baseline = {}) {
  return {
    cpu: toNumber(row?.cpu, baseline.cpu),
    ram: toNumber(row?.ram, baseline.ram),
    disk: toNumber(row?.disk, baseline.disk),
    temperature: toNumber(row?.temperature, baseline.temperature),
    latency: toNumber(row?.latency, baseline.latency),
    throughput: toNumber(row?.throughput, baseline.throughput),
    errorRate: toNumber(row?.error_rate, baseline.errorRate),
    network: toNumber(row?.network, baseline.network),
    responseTime: toNumber(row?.response_time, baseline.responseTime),
    activeProcesses: toNumber(row?.active_processes, baseline.activeProcesses),
    uptimeHours: toNumber(row?.uptime_hours, baseline.uptimeHours),
    healthScore: toNumber(row?.health_score, baseline.healthScore),
    probability: toNumber(row?.probability, baseline.probability),
    status: row?.status,
    dangerLabel: row?.danger_label,
    recommendation: row?.recommendation,
    rootCause: row?.root_cause,
    estimatedDowntime: row?.estimated_downtime,
    predictedConfidence: row?.predicted_confidence,
    explanation: row?.explanation || [],
    lastUpdated: row?.created_at ? new Date(row.created_at).toISOString() : new Date().toISOString()
  };
}

export function isDatabaseConnected() {
  return connected;
}

export async function initializeDatabase(serverProfiles) {
  try {
    await pool.query("SELECT 1");
    await migrateDatabase();
    await seedServers(serverProfiles);
    connected = true;
    console.log("PostgreSQL connected and ready");
    return true;
  } catch (error) {
    connected = false;
    console.warn("PostgreSQL unavailable. Running with in-memory data only:", error.message);
    return false;
  }
}

async function migrateDatabase() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS servers (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      role TEXT NOT NULL,
      baseline JSONB NOT NULL DEFAULT '{}'::jsonb,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS telemetry (
      id BIGSERIAL PRIMARY KEY,
      server_id TEXT NOT NULL REFERENCES servers(id) ON DELETE CASCADE,
      cpu NUMERIC(6,2) NOT NULL,
      ram NUMERIC(6,2) NOT NULL,
      disk NUMERIC(6,2) NOT NULL,
      temperature NUMERIC(6,2) NOT NULL,
      latency NUMERIC(8,2) DEFAULT 0,
      throughput NUMERIC(8,2) DEFAULT 0,
      error_rate NUMERIC(8,3) DEFAULT 0,
      network NUMERIC(8,2) DEFAULT 0,
      response_time NUMERIC(8,2) DEFAULT 0,
      active_processes INTEGER DEFAULT 0,
      uptime_hours NUMERIC(12,2) DEFAULT 0,
      health_score NUMERIC(6,2) DEFAULT 0,
      probability NUMERIC(6,2) DEFAULT 0,
      status TEXT,
      danger_label TEXT,
      recommendation TEXT,
      root_cause TEXT,
      estimated_downtime TEXT,
      predicted_confidence TEXT,
      explanation JSONB NOT NULL DEFAULT '[]'::jsonb,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS alerts (
      id TEXT PRIMARY KEY,
      server_id TEXT NOT NULL REFERENCES servers(id) ON DELETE CASCADE,
      server_name TEXT NOT NULL,
      message TEXT NOT NULL,
      detail TEXT,
      level TEXT NOT NULL,
      probability NUMERIC(6,2) NOT NULL,
      active BOOLEAN NOT NULL DEFAULT TRUE,
      acknowledged BOOLEAN NOT NULL DEFAULT FALSE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS reports (
      id TEXT PRIMARY KEY,
      server_id TEXT NOT NULL REFERENCES servers(id) ON DELETE CASCADE,
      server_name TEXT NOT NULL,
      probability NUMERIC(6,2) NOT NULL,
      status TEXT NOT NULL,
      recommendation TEXT,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE INDEX IF NOT EXISTS telemetry_server_created_idx ON telemetry(server_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS alerts_active_idx ON alerts(active);
  `);
}

async function seedServers(serverProfiles) {
  for (const profile of serverProfiles) {
    await pool.query(
      `
        INSERT INTO servers (id, name, role, baseline)
        VALUES ($1, $2, $3, $4::jsonb)
        ON CONFLICT (id) DO UPDATE SET
          name = EXCLUDED.name,
          role = EXCLUDED.role,
          baseline = servers.baseline || EXCLUDED.baseline,
          updated_at = NOW()
      `,
      [profile.id, profile.name, profile.role, JSON.stringify(profile)]
    );
  }
}

export async function loadServersFromDatabase() {
  if (!connected) return [];

  const result = await pool.query("SELECT * FROM servers ORDER BY id");
  const servers = [];

  for (const serverRow of result.rows) {
    const historyResult = await pool.query(
      `
        SELECT *
        FROM (
          SELECT *
          FROM telemetry
          WHERE server_id = $1
          ORDER BY created_at DESC
          LIMIT 16
        ) recent
        ORDER BY created_at ASC
      `,
      [serverRow.id]
    );

    const baseline = serverRow.baseline || {};
    const latestRow = historyResult.rows.at(-1);
    const latest = rowToSnapshot(latestRow, baseline);
    const historyRows = historyResult.rows.length ? historyResult.rows : [baseline];

    servers.push({
      id: serverRow.id,
      name: serverRow.name,
      role: serverRow.role,
      ...baseline,
      ...latest,
      timeline: [],
      history: {
        cpu: historyRows.map((row) => toNumber(row.cpu, baseline.cpu)),
        ram: historyRows.map((row) => toNumber(row.ram, baseline.ram)),
        disk: historyRows.map((row) => toNumber(row.disk, baseline.disk)),
        temperature: historyRows.map((row) => toNumber(row.temperature, baseline.temperature)),
        errorRate: historyRows.map((row) => toNumber(row.error_rate ?? row.errorRate, baseline.errorRate)),
        network: historyRows.map((row) => toNumber(row.network, baseline.network))
      }
    });
  }

  return servers;
}

export async function saveTelemetrySnapshot(server) {
  if (!connected) return;

  await pool.query(
    `
      INSERT INTO telemetry (
        server_id, cpu, ram, disk, temperature, latency, throughput, error_rate,
        network, response_time, active_processes, uptime_hours, health_score,
        probability, status, danger_label, recommendation, root_cause,
        estimated_downtime, predicted_confidence, explanation
      )
      VALUES (
        $1, $2, $3, $4, $5, $6, $7, $8,
        $9, $10, $11, $12, $13,
        $14, $15, $16, $17, $18,
        $19, $20, $21::jsonb
      )
    `,
    [
      server.id,
      server.cpu,
      server.ram,
      server.disk,
      server.temperature,
      server.latency ?? 0,
      server.throughput ?? 0,
      server.errorRate ?? 0,
      server.network ?? 0,
      server.responseTime ?? 0,
      server.activeProcesses ?? 0,
      server.uptimeHours ?? 0,
      server.healthScore ?? 0,
      server.probability ?? 0,
      server.status,
      server.dangerLabel,
      server.recommendation,
      server.rootCause,
      server.estimatedDowntime,
      server.predictedConfidence,
      JSON.stringify(server.explanation || [])
    ]
  );
}

export async function saveAlerts(alerts) {
  if (!connected) return;

  await pool.query("UPDATE alerts SET active = FALSE, updated_at = NOW()");

  for (const alert of alerts) {
    await pool.query(
      `
        INSERT INTO alerts (id, server_id, server_name, message, detail, level, probability, active, acknowledged)
        VALUES ($1, $2, $3, $4, $5, $6, $7, TRUE, $8)
        ON CONFLICT (id) DO UPDATE SET
          server_name = EXCLUDED.server_name,
          message = EXCLUDED.message,
          detail = EXCLUDED.detail,
          level = EXCLUDED.level,
          probability = EXCLUDED.probability,
          active = TRUE,
          acknowledged = EXCLUDED.acknowledged,
          updated_at = NOW()
      `,
      [
        alert.id,
        alert.serverId,
        alert.server,
        alert.message,
        alert.detail,
        alert.level,
        alert.probability,
        alert.acknowledged ?? false
      ]
    );
  }
}

export async function saveReports(reports) {
  if (!connected) return;

  for (const report of reports) {
    await pool.query(
      `
        INSERT INTO reports (id, server_id, server_name, probability, status, recommendation)
        VALUES ($1, $2, $3, $4, $5, $6)
        ON CONFLICT (id) DO UPDATE SET
          server_name = EXCLUDED.server_name,
          probability = EXCLUDED.probability,
          status = EXCLUDED.status,
          recommendation = EXCLUDED.recommendation,
          updated_at = NOW()
      `,
      [
        report.id,
        report.serverId,
        report.server,
        report.probability,
        report.status,
        report.recommendation
      ]
    );
  }
}

export async function saveServerProfile(server) {
  if (!connected) return;

  await pool.query(
    `
      INSERT INTO servers (id, name, role, baseline, updated_at)
      VALUES ($1, $2, $3, $4::jsonb, NOW())
      ON CONFLICT (id) DO UPDATE SET
        name = EXCLUDED.name,
        role = EXCLUDED.role,
        baseline = EXCLUDED.baseline || servers.baseline,
        updated_at = NOW()
    `,
    [
      server.id,
      server.name,
      server.role,
      JSON.stringify({
        owner: server.owner,
        environment: server.environment,
        cpu: server.cpu,
        ram: server.ram,
        disk: server.disk,
        temperature: server.temperature,
        latency: server.latency,
        throughput: server.throughput,
        errorRate: server.errorRate,
        responseTime: server.responseTime,
        activeProcesses: server.activeProcesses,
        uptimeHours: server.uptimeHours
      })
    ]
  );
}

export async function deleteServerProfile(serverId) {
  if (!connected) return;
  await pool.query('DELETE FROM servers WHERE id = $1', [serverId]);
}

export async function getDatabaseStats() {
  if (!connected) {
    return { connected: false, servers: 0, telemetryRows: 0, activeAlerts: 0, reports: 0 };
  }

  const result = await pool.query(`
    SELECT
      (SELECT COUNT(*)::int FROM servers) AS servers,
      (SELECT COUNT(*)::int FROM telemetry) AS telemetry_rows,
      (SELECT COUNT(*)::int FROM alerts WHERE active = TRUE) AS active_alerts,
      (SELECT COUNT(*)::int FROM reports) AS reports
  `);

  const row = result.rows[0];
  return {
    connected: true,
    servers: row.servers,
    telemetryRows: row.telemetry_rows,
    activeAlerts: row.active_alerts,
    reports: row.reports
  };
}

