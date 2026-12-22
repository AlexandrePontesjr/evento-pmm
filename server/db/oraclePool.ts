import oracledb from "oracledb";

oracledb.outFormat = oracledb.OUT_FORMAT_OBJECT;
oracledb.autoCommit = false;

export interface OracleConfig {
  enabled: boolean;
  user: string;
  password: string;
  connectString: string;
  authSchema: string;
  appSchema: string;
  systemId?: string;
}

const SAFE_SCHEMA_NAME = /^[A-Z][A-Z0-9_]{0,29}$/;

function sanitizeSchema(raw: string | undefined, fallback: string): string {
  const clean = (raw ?? fallback).trim().toUpperCase();
  return SAFE_SCHEMA_NAME.test(clean) ? clean : fallback;
}

export function getOracleConfig(
  env: Record<string, string | undefined> = process.env
): OracleConfig {
  const user = env.ORACLE_USER?.trim() ?? "";
  const password = env.ORACLE_PASSWORD ?? "";
  const connectString = env.ORACLE_CONNECT_STRING?.trim() ?? "";
  const enabledFlag = env.ORACLE_ENABLED?.trim().toLowerCase();
  const enabled =
    enabledFlag === "true" ||
    (enabledFlag !== "false" && Boolean(user && password && connectString));

  return {
    enabled,
    user,
    password,
    connectString,
    authSchema: sanitizeSchema(env.ORACLE_AUTH_SCHEMA, "SEMAD"),
    appSchema: sanitizeSchema(env.ORACLE_APP_SCHEMA, "EVENTO_PMM"),
    systemId: env.ORACLE_SYSTEM_ID?.trim() || undefined,
  };
}

let poolPromise: Promise<oracledb.Pool> | null = null;

export async function getOraclePool(
  env: Record<string, string | undefined> = process.env
): Promise<oracledb.Pool | null> {
  const cfg = getOracleConfig(env);
  if (!cfg.enabled) return null;
  if (!poolPromise) {
    poolPromise = oracledb.createPool({
      user: cfg.user,
      password: cfg.password,
      connectString: cfg.connectString,
      poolMin: 1,
      poolMax: 10,
      poolIncrement: 1,
      queueTimeout: 10_000,
    });
  }
  return poolPromise;
}

export async function withOracleConnection<T>(
  fn: (conn: oracledb.Connection, cfg: OracleConfig) => Promise<T>,
  env: Record<string, string | undefined> = process.env
): Promise<T | null> {
  const cfg = getOracleConfig(env);
  if (!cfg.enabled) return null;
  const pool = await getOraclePool(env);
  if (!pool) return null;
  const conn = await pool.getConnection();
  try {
    return await fn(conn, cfg);
  } finally {
    await conn.close().catch(() => undefined);
  }
}

export async function closeOraclePool(): Promise<void> {
  if (!poolPromise) return;
  const current = poolPromise;
  poolPromise = null;
  try {
    const pool = await current;
    await pool.close(5);
  } catch {
    // ignore shutdown errors
  }
}
