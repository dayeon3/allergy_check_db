import mysql, { type Pool } from 'mysql2/promise';

export class DbError extends Error {
  statusCode: number;
  code: string;

  constructor(message: string, code = 'DB_ERROR', statusCode = 503) {
    super(message);
    this.name = 'DbError';
    this.code = code;
    this.statusCode = statusCode;
  }
}

let pool: Pool | null = null;
let lastConfigKey = '';

function getDbConfig() {
  const host = (process.env.DB_HOST ?? '').trim();
  const portRaw = (process.env.DB_PORT ?? '3306').trim();
  const user = (process.env.DB_USER ?? '').trim();
  const password = process.env.DB_PASSWORD ?? '';
  const database = (process.env.DB_NAME ?? '').trim();
  const sslEnabled = (process.env.DB_SSL ?? 'false').trim().toLowerCase() === 'true';
  const port = Number.parseInt(portRaw, 10) || 3306;

  return { host, port, user, password, database, sslEnabled };
}

export function isDbConfigured(): boolean {
  const { host, user, database } = getDbConfig();
  return Boolean(host && user && database);
}

export function getPool(): Pool {
  const cfg = getDbConfig();
  if (!cfg.host || !cfg.user || !cfg.database) {
    throw new DbError(
      '데이터베이스 연결 설정(DB_HOST, DB_USER, DB_PASSWORD, DB_NAME)이 아직 구성되지 않았습니다. AI Studio Settings(Secrets)에서 설정해 주세요.',
      'DB_NOT_CONFIGURED',
      503,
    );
  }

  const configKey = `${cfg.host}:${cfg.port}:${cfg.user}:${cfg.database}:${cfg.sslEnabled}`;
  if (!pool || lastConfigKey !== configKey) {
    if (pool) {
      void pool.end().catch(() => {});
    }
    pool = mysql.createPool({
      host: cfg.host,
      port: cfg.port,
      user: cfg.user,
      password: cfg.password,
      database: cfg.database,
      ssl: cfg.sslEnabled ? { rejectUnauthorized: false } : undefined,
      charset: 'utf8mb4',
      waitForConnections: true,
      connectionLimit: 10,
      queueLimit: 0,
      connectTimeout: 10000,
    });
    lastConfigKey = configKey;
  }

  return pool;
}

export function formatDbErrorMessage(err: unknown): { status: number; code: string; message: string } {
  if (err instanceof DbError) {
    return { status: err.statusCode, code: err.code, message: err.message };
  }
  const e = err as { code?: string; message?: string };
  const code = e?.code ?? 'DB_CONNECTION_FAILED';

  if (code === 'ECONNREFUSED' || code === 'ETIMEDOUT' || code === 'ENOTFOUND' || code === 'EHOSTUNREACH') {
    return {
      status: 503,
      code,
      message: `외부 MySQL 서버에 연결할 수 없습니다(${code}). DB_HOST, DB_PORT, 방화벽 및 SSL 설정을 확인해 주세요.`,
    };
  }
  if (code === 'ER_ACCESS_DENIED_ERROR') {
    return {
      status: 503,
      code,
      message: 'MySQL 사용자 인증에 실패했습니다. DB_USER와 DB_PASSWORD를 확인해 주세요.',
    };
  }
  if (code === 'ER_BAD_DB_ERROR') {
    return {
      status: 503,
      code,
      message: '지정한 데이터베이스(DB_NAME)를 찾을 수 없습니다.',
    };
  }
  if (code === 'ER_NO_SUCH_TABLE') {
    return {
      status: 500,
      code,
      message: `필요한 테이블이 데이터베이스에 존재하지 않습니다: ${e?.message ?? ''}`,
    };
  }
  if (code === 'ER_DUP_ENTRY') {
    return {
      status: 409,
      code,
      message: '이미 등록된 중복 데이터입니다(예: 동일한 이메일).',
    };
  }

  return {
    status: 500,
    code,
    message: `데이터베이스 처리 중 오류가 발생했습니다: ${e?.message ?? '알 수 없는 오류'}`,
  };
}
