import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { type NextFunction, type Request, type Response } from 'express';
import type { RowDataPacket } from 'mysql2/promise';
import { formatDbErrorMessage, getPool, isDbConfigured } from './server/db.ts';
import {
  deleteUserCredential,
  hasUserCredential,
  setUserPassword,
  verifyUserPassword,
} from './server/credentials.ts';
import { PRDKIND_CATEGORY_TABLE } from './server/allergy.ts';
import {
  getSyncStatus,
  PublicApiError,
  startFoodSync,
  startHospitalSync,
  syncFoodsByKeyword,
} from './server/publicData.ts';
import {
  SQL_ADMIN_COUNT_CHECK_LOGS,
  SQL_ADMIN_COUNT_FOODS,
  SQL_ADMIN_COUNT_HOSPITALS,
  SQL_ADMIN_DASHBOARD_ETC_RATIO,
  SQL_ADMIN_DASHBOARD_STATUS_CASE,
  SQL_ADMIN_DELETE_USER,
  SQL_ADMIN_GET_FOOD_RAW_DETAIL,
  SQL_ADMIN_INSERT_EXTRA_CATEGORIES,
  SQL_ADMIN_INSERT_USER,
  SQL_ADMIN_LIST_CHECK_LOGS,
  SQL_ADMIN_LIST_FOODS,
  SQL_ADMIN_LIST_HOSPITALS,
  SQL_ADMIN_LIST_USERS,
  SQL_ADMIN_RECENT_7D_CHECK_DAILY,
  SQL_ADMIN_RECENT_7D_CHECK_SUMMARY,
  SQL_ADMIN_REMAP_FOOD_CATEGORIES,
  SQL_ADMIN_RENAME_BASE_CATEGORIES,
  SQL_ADMIN_STATS_BY_ALLERGEN,
  SQL_ADMIN_STATS_BY_CATEGORY,
  SQL_ADMIN_STATS_BY_STATUS,
  SQL_ADMIN_STATS_HOSPITALS_BY_ER_LEVEL,
  SQL_ADMIN_STATS_HOSPITALS_BY_SIDO,
  SQL_ADMIN_TABLE_COUNTS,
  SQL_ADMIN_TOP_ETC_PRDKIND,
  SQL_ADMIN_UPDATE_USER,
  SQL_COUNT_USER_SEARCH_FOODS,
  SQL_DELETE_FOOD_ALLERGENS,
  SQL_DELETE_USER_ALLERGENS,
  SQL_GET_ACTION_GUIDES,
  SQL_GET_ALLERGENS,
  SQL_GET_ALTERNATIVE_FOODS,
  SQL_GET_CATEGORIES,
  SQL_GET_FOOD_ALLERGENS,
  SQL_GET_FOOD_DETAIL,
  SQL_GET_FOOD_ID_BY_REPORT_NO,
  SQL_GET_NEARBY_HOSPITALS,
  SQL_GET_PUBLIC_CATEGORIES,
  SQL_GET_SAMPLE_ACCOUNTS,
  SQL_GET_SAMPLE_USER_BY_ID,
  SQL_GET_SYMPTOMS,
  SQL_GET_USER_ALLERGENS,
  SQL_GET_USER_BY_EMAIL,
  SQL_GET_USER_BY_ID,
  SQL_GET_USER_HISTORY,
  SQL_INSERT_CHECK_HISTORY,
  SQL_INSERT_FOOD_ALLERGEN,
  SQL_INSERT_USER_ALLERGEN,
  SQL_REGISTER_USER,
  SQL_SEARCH_FOODS,
  SQL_SEARCH_USER_FOODS,
  SQL_STATS_BY_ALLERGY_STATUS,
  SQL_STATS_CATEGORY_JUDGMENT,
  SQL_STATS_MANUFACTURER_ALLERGY_STATUS,
  SQL_STATS_TOP_ALLERGENS,
  SQL_UPSERT_FOOD,
  SQL_UPSERT_HOSPITAL,
} from './server/queries.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(express.json());

function parsePositiveInt(val: unknown): number | null {
  if (val === undefined || val === null || val === '') return null;
  const n = Number.parseInt(String(val), 10);
  return Number.isFinite(n) && n > 0 ? n : null;
}

function buildAlternativeFoodParams(
  userId: number,
  categoryId: number,
  foodId: number,
  prdkind: unknown,
  foodName: unknown,
): Array<string | number> {
  const cleanPrdkind = typeof prdkind === 'string' ? prdkind.trim() : '';
  const rawName = typeof foodName === 'string' ? foodName : '';
  const tokens = Array.from(
    new Set(
      rawName
        .split(/[\s()[\]{}·,./+\-_:;!?'"~]+/)
        .map((t) => t.trim())
        .filter((t) => t.length >= 2),
    ),
  ).slice(0, 5);

  const wordParams: string[] = [];
  for (let i = 0; i < 5; i += 1) {
    const w = tokens[i] ?? '';
    if (w) {
      const escaped = w.replace(/[\\%_]/g, '\\$&');
      wordParams.push(w, `%${escaped}%`);
    } else {
      wordParams.push('', '');
    }
  }

  return [userId, categoryId, foodId, cleanPrdkind, cleanPrdkind, ...wordParams];
}

interface AuthTokenPayload {
  sub: number;
  user_id: number;
  user_name: string;
  email: string;
  jti: string;
  typ: 'user_session';
  iat: number;
  exp: number;
}

interface AuthenticatedRequest extends Request {
  authUser?: AuthTokenPayload;
}

// ADMIN_TOKEN과 분리된 이용자 세션 서명키 (SESSION_SECRET 미설정 시 서버 기동 시 랜덤 생성)
const SESSION_SIGNING_SECRET =
  (process.env.SESSION_SECRET ?? '').trim() || crypto.randomBytes(32).toString('hex');
const USER_TOKEN_TTL_SECONDS = 60 * 60 * 24; // 24시간
const revokedTokens = new Map<string, number>();

function pruneRevokedTokens(nowSec: number) {
  for (const [jti, exp] of revokedTokens.entries()) {
    if (exp <= nowSec) {
      revokedTokens.delete(jti);
    }
  }
}

function signUserToken(user: { user_id: number; user_name: string; email: string }): string {
  const nowSec = Math.floor(Date.now() / 1000);
  const headerPart = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const payload: AuthTokenPayload = {
    sub: user.user_id,
    user_id: user.user_id,
    user_name: user.user_name,
    email: user.email,
    jti: crypto.randomUUID(),
    typ: 'user_session',
    iat: nowSec,
    exp: nowSec + USER_TOKEN_TTL_SECONDS,
  };
  const payloadPart = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sigPart = crypto
    .createHmac('sha256', SESSION_SIGNING_SECRET)
    .update(`${headerPart}.${payloadPart}`)
    .digest('base64url');
  return `${headerPart}.${payloadPart}.${sigPart}`;
}

function verifyUserToken(token: string): AuthTokenPayload | null {
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [headerPart, payloadPart, sigPart] = parts;
  if (!headerPart || !payloadPart || !sigPart) return null;

  try {
    const expectedSig = crypto
      .createHmac('sha256', SESSION_SIGNING_SECRET)
      .update(`${headerPart}.${payloadPart}`)
      .digest();
    const providedSig = Buffer.from(sigPart, 'base64url');
    if (
      expectedSig.length !== providedSig.length ||
      !crypto.timingSafeEqual(expectedSig, providedSig)
    ) {
      return null;
    }

    const header = JSON.parse(Buffer.from(headerPart, 'base64url').toString('utf8')) as {
      alg?: unknown;
      typ?: unknown;
    };
    if (header.alg !== 'HS256' || header.typ !== 'JWT') return null;

    const payload = JSON.parse(
      Buffer.from(payloadPart, 'base64url').toString('utf8'),
    ) as Partial<AuthTokenPayload>;

    const nowSec = Math.floor(Date.now() / 1000);
    if (
      payload.typ !== 'user_session' ||
      typeof payload.user_id !== 'number' ||
      !Number.isInteger(payload.user_id) ||
      payload.user_id <= 0 ||
      typeof payload.user_name !== 'string' ||
      typeof payload.email !== 'string' ||
      typeof payload.jti !== 'string' ||
      typeof payload.exp !== 'number' ||
      payload.exp <= nowSec
    ) {
      return null;
    }

    pruneRevokedTokens(nowSec);
    if (revokedTokens.has(payload.jti)) {
      return null;
    }

    return payload as AuthTokenPayload;
  } catch {
    return null;
  }
}

function extractBearerToken(req: Request): string | null {
  const rawAuth = String(req.header('authorization') ?? '').trim();
  if (!rawAuth.toLowerCase().startsWith('bearer ')) return null;
  const token = rawAuth.slice(7).trim();
  return token || null;
}

function requireUserAuth(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const token = extractBearerToken(req);
  if (!token) {
    res.status(401).json({
      error: '로그인이 필요합니다.',
      code: 'UNAUTHORIZED',
    });
    return;
  }

  const payload = verifyUserToken(token);
  if (!payload) {
    res.status(401).json({
      error: '로그인 세션이 만료되었거나 유효하지 않습니다. 다시 로그인해 주세요.',
      code: 'UNAUTHORIZED',
    });
    return;
  }

  req.authUser = payload;
  next();
}

function hasValidAdminToken(req: Request): boolean {
  const configured = (process.env.ADMIN_TOKEN ?? '').trim();
  if (!configured) return false;

  const provided = String(req.header('x-admin-token') ?? '').trim();
  if (!provided) return false;

  const expectedHash = crypto.createHash('sha256').update(configured).digest();
  const providedHash = crypto.createHash('sha256').update(provided).digest();
  return crypto.timingSafeEqual(expectedHash, providedHash);
}

function allowAdminReadOrToken(req: Request, res: Response, next: NextFunction) {
  const provided = String(req.header('x-admin-token') ?? '').trim();
  if (!provided) {
    next();
    return;
  }

  const configured = (process.env.ADMIN_TOKEN ?? '').trim();
  if (!configured) {
    res.status(503).json({
      error: '서버에 ADMIN_TOKEN 환경변수가 설정되지 않았습니다. AI Studio Settings(Secrets)에서 ADMIN_TOKEN을 먼저 설정해 주세요.',
      code: 'ADMIN_TOKEN_NOT_CONFIGURED',
    });
    return;
  }

  if (!hasValidAdminToken(req)) {
    res.status(401).json({
      error: '관리자 토큰이 일치하지 않습니다.',
      code: 'UNAUTHORIZED',
    });
    return;
  }

  next();
}

function requireAdminToken(req: Request, res: Response, next: NextFunction) {
  const provided = String(req.header('x-admin-token') ?? '').trim();
  if (!provided) {
    res.status(403).json({
      error: '읽기 전용 모드에서는 변경할 수 없습니다',
      code: 'READ_ONLY_MODE',
    });
    return;
  }

  const configured = (process.env.ADMIN_TOKEN ?? '').trim();
  if (!configured) {
    res.status(503).json({
      error: '서버에 ADMIN_TOKEN 환경변수가 설정되지 않았습니다. AI Studio Settings(Secrets)에서 ADMIN_TOKEN을 먼저 설정해 주세요.',
      code: 'ADMIN_TOKEN_NOT_CONFIGURED',
    });
    return;
  }

  if (!hasValidAdminToken(req)) {
    res.status(401).json({
      error: '관리자 토큰이 일치하지 않습니다.',
      code: 'UNAUTHORIZED',
    });
    return;
  }

  next();
}

function sendDbError(res: Response, err: unknown) {
  const formatted = formatDbErrorMessage(err);
  if (formatted.code === 'DB_NOT_CONFIGURED') {
    console.warn('[DB Notice]', formatted.code, formatted.message);
  } else {
    console.error('[DB Error]', formatted.code, formatted.message);
  }
  res.status(formatted.status).json({
    error: formatted.message,
    code: formatted.code,
  });
}

// ----------------------------------------------------------------------------
// Health Check
// ----------------------------------------------------------------------------
app.get('/api/health', async (_req, res) => {
  if (!isDbConfigured()) {
    res.status(503).json({
      ok: false,
      dbConfigured: false,
      message: 'DB 환경변수가 설정되지 않았습니다.',
    });
    return;
  }
  try {
    const pool = getPool();
    await pool.query('SELECT 1 AS ok');
    res.json({ ok: true, dbConfigured: true });
  } catch (err) {
    sendDbError(res, err);
  }
});

// ----------------------------------------------------------------------------
// 1. 인증 (로그인 / 로그아웃 / 내 세션 / 샘플 계정 예시)
// ----------------------------------------------------------------------------
app.get('/api/auth/samples', async (_req, res) => {
  try {
    const pool = getPool();
    const [rows] = await pool.query<RowDataPacket[]>(SQL_GET_SAMPLE_ACCOUNTS);
    res.json({ samples: rows });
  } catch (err) {
    sendDbError(res, err);
  }
});

app.post('/api/auth/demo-login', async (req, res) => {
  const rawUserId = (req.body as { userId?: unknown })?.userId;
  const userId = parsePositiveInt(rawUserId);

  if (!userId) {
    res.status(400).json({
      error: '유효한 샘플 회원 번호(userId)를 입력해 주세요.',
      code: 'INVALID_USER_ID',
    });
    return;
  }

  // 가상 샘플 회원 40명(user_id 1~40, 자체 비밀번호 미등록 계정)만 비밀번호 없이 체험 로그인 허용
  if (userId > 40 || hasUserCredential(userId)) {
    res.status(403).json({
      error: '샘플 회원(가상 데이터 40명)만 바로 체험 로그인이 가능합니다.',
      code: 'DEMO_LOGIN_SAMPLE_ONLY',
    });
    return;
  }

  try {
    const pool = getPool();
    const [rows] = await pool.query<RowDataPacket[]>(SQL_GET_SAMPLE_USER_BY_ID, [userId]);
    const user = rows[0] as
      | { user_id: number; user_name: string; email: string; allergen_count: number }
      | undefined;

    if (!user) {
      res.status(403).json({
        error: '샘플 회원(가상 데이터 40명)만 바로 체험 로그인이 가능합니다.',
        code: 'DEMO_LOGIN_SAMPLE_ONLY',
      });
      return;
    }

    const verifiedUserId = Number(user.user_id);
    const token = signUserToken({
      user_id: verifiedUserId,
      user_name: String(user.user_name),
      email: String(user.email),
    });

    res.json({
      token,
      user: {
        user_id: verifiedUserId,
        user_name: String(user.user_name),
        email: String(user.email),
        allergen_count: Number(user.allergen_count ?? 0),
      },
    });
  } catch (err) {
    sendDbError(res, err);
  }
});

app.post('/api/auth/register', async (req, res) => {
  const body = (req.body ?? {}) as {
    user_name?: unknown;
    email?: unknown;
    password?: unknown;
    allergenIds?: unknown;
  };

  const userName = typeof body.user_name === 'string' ? body.user_name.trim() : '';
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const password = typeof body.password === 'string' ? body.password : '';
  const rawAllergenIds = Array.isArray(body.allergenIds) ? body.allergenIds : [];

  if (!userName || userName.length > 50) {
    res.status(400).json({
      error: '이름은 1~50자로 입력해 주세요.',
      code: 'INVALID_USER_NAME',
    });
    return;
  }

  if (!email || email.length > 100 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    res.status(400).json({
      error: '유효한 이메일 주소를 입력해 주세요.',
      code: 'INVALID_EMAIL',
    });
    return;
  }

  if (password.length < 6 || password.length > 100) {
    res.status(400).json({
      error: '비밀번호는 6자 이상 100자 이하로 입력해 주세요.',
      code: 'INVALID_PASSWORD',
    });
    return;
  }

  const requestedAllergenIds = Array.from(
    new Set(
      rawAllergenIds
        .map((v) => Number.parseInt(String(v), 10))
        .filter((n) => Number.isInteger(n) && n > 0),
    ),
  );

  try {
    const pool = getPool();

    const [existingRows] = await pool.query<RowDataPacket[]>(SQL_GET_USER_BY_EMAIL, [email]);
    if (existingRows.length > 0) {
      res.status(409).json({
        error: '이미 가입된 이메일입니다. 로그인해 주세요.',
        code: 'EMAIL_ALREADY_EXISTS',
      });
      return;
    }

    let validAllergenIds: number[] = [];
    if (requestedAllergenIds.length > 0) {
      const [allergenRows] = await pool.query<RowDataPacket[]>(SQL_GET_ALLERGENS);
      const validSet = new Set(allergenRows.map((r) => Number(r.allergen_id)));
      validAllergenIds = requestedAllergenIds.filter((id) => validSet.has(id));
    }

    const conn = await pool.getConnection();
    let insertId = 0;
    let credentialSaved = false;

    try {
      await conn.beginTransaction();
      const [result] = await conn.query(SQL_REGISTER_USER, [userName, email]);
      insertId = (result as { insertId?: number }).insertId ?? 0;
      if (!insertId) {
        throw new Error('회원 등록 후 번호를 확인하지 못했습니다.');
      }

      for (const allergenId of validAllergenIds) {
        await conn.query(SQL_INSERT_USER_ALLERGEN, [insertId, allergenId]);
      }

      setUserPassword(insertId, password);
      credentialSaved = true;

      await conn.commit();
    } catch (txErr) {
      await conn.rollback();
      if (credentialSaved && insertId > 0) {
        deleteUserCredential(insertId);
      }
      throw txErr;
    } finally {
      conn.release();
    }

    const [rows] = await pool.query<RowDataPacket[]>(SQL_GET_USER_BY_ID, [insertId]);
    const createdUser = rows[0] as
      | { user_id: number; user_name: string; email: string; allergen_count: number }
      | undefined;

    const userPayload = createdUser
      ? {
          user_id: Number(createdUser.user_id),
          user_name: String(createdUser.user_name),
          email: String(createdUser.email),
          allergen_count: Number(createdUser.allergen_count ?? 0),
        }
      : {
          user_id: insertId,
          user_name: userName,
          email,
          allergen_count: validAllergenIds.length,
        };

    res.status(201).json({
      user: userPayload,
      message: '회원가입이 완료되었습니다. 가입한 이메일과 비밀번호로 로그인해 주세요.',
    });
  } catch (err) {
    const e = err as { code?: string };
    if (e?.code === 'ER_DUP_ENTRY') {
      res.status(409).json({
        error: '이미 가입된 이메일입니다. 로그인해 주세요.',
        code: 'EMAIL_ALREADY_EXISTS',
      });
      return;
    }
    sendDbError(res, err);
  }
});

app.post('/api/auth/login', async (req, res) => {
  const rawEmail = (req.body as { email?: unknown })?.email;
  const rawPassword = (req.body as { password?: unknown })?.password;

  const email = typeof rawEmail === 'string' ? rawEmail.trim() : '';
  const password = typeof rawPassword === 'string' ? rawPassword : '';

  if (!email || !password) {
    res.status(400).json({
      error: '이메일과 비밀번호를 모두 입력해 주세요.',
      code: 'MISSING_CREDENTIALS',
    });
    return;
  }

  try {
    const pool = getPool();
    const [rows] = await pool.query<RowDataPacket[]>(SQL_GET_USER_BY_EMAIL, [email]);
    const user = rows[0] as
      | { user_id: number; user_name: string; email: string; allergen_count: number }
      | undefined;

    if (!user) {
      // 타이밍 차이를 줄이기 위해 동일 해시 연산 후 401 반환
      crypto.createHash('sha256').update(password).digest();
      res.status(401).json({
        error: '이메일 또는 비밀번호가 올바르지 않습니다.',
        code: 'INVALID_CREDENTIALS',
      });
      return;
    }

    const userId = Number(user.user_id);
    if (hasUserCredential(userId)) {
      const passwordOk = verifyUserPassword(userId, password);
      if (!passwordOk) {
        res.status(401).json({
          error: '이메일 또는 비밀번호가 올바르지 않습니다.',
          code: 'INVALID_CREDENTIALS',
        });
        return;
      }
    } else {
      const demoPassword = (process.env.DEMO_PASSWORD ?? '').trim();
      if (!demoPassword) {
        res.status(503).json({
          error: '샘플 계정 로그인을 위해 서버에 DEMO_PASSWORD 환경변수를 설정하거나 새 계정으로 회원가입해 주세요.',
          code: 'DEMO_PASSWORD_NOT_CONFIGURED',
        });
        return;
      }
      const expectedHash = crypto.createHash('sha256').update(demoPassword).digest();
      const providedHash = crypto.createHash('sha256').update(password).digest();
      if (!crypto.timingSafeEqual(expectedHash, providedHash)) {
        res.status(401).json({
          error: '이메일 또는 비밀번호가 올바르지 않습니다.',
          code: 'INVALID_CREDENTIALS',
        });
        return;
      }
    }

    const token = signUserToken({
      user_id: userId,
      user_name: String(user.user_name),
      email: String(user.email),
    });

    res.json({
      token,
      user: {
        user_id: userId,
        user_name: String(user.user_name),
        email: String(user.email),
        allergen_count: Number(user.allergen_count ?? 0),
      },
    });
  } catch (err) {
    sendDbError(res, err);
  }
});

app.post('/api/auth/logout', (req, res) => {
  const token = extractBearerToken(req);
  if (token) {
    const payload = verifyUserToken(token);
    if (payload) {
      revokedTokens.set(payload.jti, payload.exp);
    }
  }
  res.json({ ok: true, message: '로그아웃되었습니다.' });
});

app.get('/api/auth/me', requireUserAuth, async (req: AuthenticatedRequest, res) => {
  const authUser = req.authUser!;
  try {
    const pool = getPool();
    const [rows] = await pool.query<RowDataPacket[]>(SQL_GET_USER_BY_ID, [authUser.user_id]);
    const user = rows[0];
    if (!user) {
      res.status(401).json({
        error: '회원 정보를 찾을 수 없습니다. 다시 로그인해 주세요.',
        code: 'UNAUTHORIZED',
      });
      return;
    }
    res.json({ user });
  } catch (err) {
    sendDbError(res, err);
  }
});

// ----------------------------------------------------------------------------
// 1-1. 회원 알레르기 관리 (토큰 user_id 본인만 허용, 타인 id 요청 시 403)
// ----------------------------------------------------------------------------
app.get('/api/users', requireUserAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const pool = getPool();
    const [rows] = await pool.query<RowDataPacket[]>(SQL_GET_USER_BY_ID, [
      req.authUser!.user_id,
    ]);
    res.json({ users: rows });
  } catch (err) {
    sendDbError(res, err);
  }
});

app.get('/api/users/:id/allergens', requireUserAuth, async (req: AuthenticatedRequest, res) => {
  const requestedId = parsePositiveInt(req.params.id);
  if (!requestedId) {
    res.status(400).json({ error: '유효하지 않은 회원 번호입니다.' });
    return;
  }
  const tokenUserId = req.authUser!.user_id;
  if (requestedId !== tokenUserId) {
    res.status(403).json({
      error: '본인의 알레르기 정보만 조회할 수 있습니다.',
      code: 'FORBIDDEN',
    });
    return;
  }
  try {
    const pool = getPool();
    const [rows] = await pool.query<RowDataPacket[]>(SQL_GET_USER_ALLERGENS, [tokenUserId]);
    res.json({ userId: tokenUserId, allergens: rows });
  } catch (err) {
    sendDbError(res, err);
  }
});

app.put('/api/users/:id/allergens', requireUserAuth, async (req: AuthenticatedRequest, res) => {
  const requestedId = parsePositiveInt(req.params.id);
  if (!requestedId) {
    res.status(400).json({ error: '유효하지 않은 회원 번호입니다.' });
    return;
  }
  const tokenUserId = req.authUser!.user_id;
  if (requestedId !== tokenUserId) {
    res.status(403).json({
      error: '본인의 알레르기 정보만 수정할 수 있습니다.',
      code: 'FORBIDDEN',
    });
    return;
  }

  const rawIds = (req.body as { allergenIds?: unknown })?.allergenIds;
  if (!Array.isArray(rawIds)) {
    res.status(400).json({ error: 'allergenIds 배열이 필요합니다.' });
    return;
  }

  const allergenIds = Array.from(
    new Set(
      rawIds
        .map((v) => Number.parseInt(String(v), 10))
        .filter((n) => Number.isFinite(n) && n > 0),
    ),
  );

  try {
    const pool = getPool();
    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();
      await conn.query(SQL_DELETE_USER_ALLERGENS, [tokenUserId]);
      for (const allergenId of allergenIds) {
        await conn.query(SQL_INSERT_USER_ALLERGEN, [tokenUserId, allergenId]);
      }
      await conn.commit();
    } catch (txErr) {
      await conn.rollback();
      throw txErr;
    } finally {
      conn.release();
    }

    const [updated] = await pool.query<RowDataPacket[]>(SQL_GET_USER_ALLERGENS, [tokenUserId]);
    res.json({
      userId: tokenUserId,
      allergens: updated,
      message: '내 알레르기 정보를 저장했어요.',
    });
  } catch (err) {
    sendDbError(res, err);
  }
});

// ----------------------------------------------------------------------------
// 2. 기준 데이터 (22종 알레르기, 9개 식품 분류)
// ----------------------------------------------------------------------------
app.get('/api/allergens', async (_req, res) => {
  try {
    const pool = getPool();
    const [rows] = await pool.query<RowDataPacket[]>(SQL_GET_ALLERGENS);
    res.json({ allergens: rows });
  } catch (err) {
    sendDbError(res, err);
  }
});

app.get('/api/categories', async (_req, res) => {
  try {
    const pool = getPool();
    const [rows] = await pool.query<RowDataPacket[]>(SQL_GET_PUBLIC_CATEGORIES);
    res.json({ categories: rows });
  } catch (err) {
    sendDbError(res, err);
  }
});

// ----------------------------------------------------------------------------
// 3. 식품 검색 & 상세 판정 & 이용 기록 (토큰 user_id 전용, 타인 id 요청 시 403)
// ----------------------------------------------------------------------------
app.get('/api/foods/search', requireUserAuth, async (req: AuthenticatedRequest, res) => {
  const tokenUserId = req.authUser!.user_id;
  if (req.query.userId !== undefined && String(req.query.userId).trim() !== '') {
    const requestedUserId = parsePositiveInt(req.query.userId);
    if (!requestedUserId || requestedUserId !== tokenUserId) {
      res.status(403).json({
        error: '로그인한 회원의 정보로만 식품을 판정할 수 있습니다.',
        code: 'FORBIDDEN',
      });
      return;
    }
  }

  const q = String(req.query.q ?? '').trim();
  const categoryId = parsePositiveInt(req.query.categoryId);
  const liveRequested = String(req.query.live ?? '0') === '1';
  const rawJudgment = String(req.query.judgment ?? '').trim();
  const validJudgments = new Set(['섭취 가능', '섭취 불가', '판단 불가']);
  const judgmentFilter = validJudgments.has(rawJudgment) ? rawJudgment : '';
  const limit = Math.min(100, parsePositiveInt(req.query.limit) ?? 50);
  const parsedOffset = Number.parseInt(String(req.query.offset ?? '0'), 10);
  const offset = Number.isFinite(parsedOffset) && parsedOffset >= 0 ? parsedOffset : 0;

  if (liveRequested && !q) {
    res.status(400).json({
      error: '실시간 공공데이터 검색은 식품명을 입력해 주세요.',
      code: 'KEYWORD_REQUIRED',
    });
    return;
  }

  try {
    const pool = getPool();
    const escapedQ = q.replace(/[\\%_]/g, '\\$&');
    const likeQ = `%${escapedQ}%`;

    const runDbSearch = async () => {
      const [[countRows], [rows]] = await Promise.all([
        pool.query<RowDataPacket[]>(SQL_COUNT_USER_SEARCH_FOODS, [
          tokenUserId,
          tokenUserId,
          q,
          likeQ,
          categoryId,
          categoryId,
        ]),
        pool.query<RowDataPacket[]>(SQL_SEARCH_USER_FOODS, [
          tokenUserId,
          q,
          likeQ,
          categoryId,
          categoryId,
          judgmentFilter,
          judgmentFilter,
          limit,
          offset,
        ]),
      ]);
      const countRow = countRows[0] ?? {};
      return {
        items: rows,
        counts: {
          total: Number(countRow.total_count ?? 0) || 0,
          safe: Number(countRow.safe_count ?? 0) || 0,
          avoid: Number(countRow.avoid_count ?? 0) || 0,
          unknown: Number(countRow.unknown_count ?? 0) || 0,
        },
      };
    };

    let source: 'db' | 'api' = 'db';
    let liveMeta: { fetchedCount: number; upsertedCount: number } | null = null;
    const apiWarning: string | null = null;

    if (liveRequested) {
      try {
        liveMeta = await syncFoodsByKeyword(q);
        source = 'api';
      } catch (apiErr) {
        if (apiErr instanceof PublicApiError) {
          res.status(502).json({
            error: apiErr.message,
            resultCode: apiErr.resultCode,
            resultMessage: apiErr.resultMessage,
            source: 'api',
          });
          return;
        }
        throw apiErr;
      }
    }

    const { items, counts } = await runDbSearch();
    const filteredTotal =
      judgmentFilter === '섭취 가능'
        ? counts.safe
        : judgmentFilter === '섭취 불가'
          ? counts.avoid
          : judgmentFilter === '판단 불가'
            ? counts.unknown
            : counts.total;
    const hasMore = offset + items.length < filteredTotal;

    const includeSql = hasValidAdminToken(req);
    const sqlQueries = includeSql
      ? [
          {
            title: '검색·분류 조건 전체 건수 및 판정별 개수 COUNT 집계',
            sql: SQL_COUNT_USER_SEARCH_FOODS.trim(),
          },
          {
            title: '식품명 LIKE 검색, SQL 알레르기 판정 및 LIMIT/OFFSET 더 보기 조회',
            sql: SQL_SEARCH_USER_FOODS.trim(),
          },
          ...(source === 'api'
            ? [
                { title: '공공데이터 실시간 식품 UPSERT', sql: SQL_UPSERT_FOOD.trim() },
                {
                  title: '식품 알레르기 매핑 갱신 (삭제 후 재등록)',
                  sql: `${SQL_DELETE_FOOD_ALLERGENS.trim()}\n${SQL_INSERT_FOOD_ALLERGEN.trim()}`,
                },
              ]
            : []),
        ]
      : undefined;

    res.json({
      items,
      counts,
      filteredTotal,
      limit,
      offset,
      hasMore,
      source,
      liveMeta,
      apiWarning,
      totalReturned: items.length,
      ...(includeSql ? { sqlQueries } : {}),
    });
  } catch (err) {
    sendDbError(res, err);
  }
});

app.get('/api/foods/:id', requireUserAuth, async (req: AuthenticatedRequest, res) => {
  const foodId = parsePositiveInt(req.params.id);
  const tokenUserId = req.authUser!.user_id;

  if (req.query.userId !== undefined && String(req.query.userId).trim() !== '') {
    const requestedUserId = parsePositiveInt(req.query.userId);
    if (!requestedUserId || requestedUserId !== tokenUserId) {
      res.status(403).json({
        error: '로그인한 회원의 정보로만 상세 판정을 조회할 수 있습니다.',
        code: 'FORBIDDEN',
      });
      return;
    }
  }

  if (!foodId) {
    res.status(400).json({ error: '유효하지 않은 식품 번호입니다.' });
    return;
  }

  try {
    const pool = getPool();

    const [detailRows] = await pool.query<RowDataPacket[]>(SQL_GET_FOOD_DETAIL, [
      tokenUserId,
      foodId,
    ]);

    if (detailRows.length === 0) {
      res.status(404).json({ error: '해당 식품을 찾을 수 없습니다.' });
      return;
    }

    const food = detailRows[0];
    const [foodAllergens] = await pool.query<RowDataPacket[]>(SQL_GET_FOOD_ALLERGENS, [
      tokenUserId,
      foodId,
    ]);
    const [allAllergens] = await pool.query<RowDataPacket[]>(SQL_GET_ALLERGENS);

    let alternatives: RowDataPacket[] = [];
    if (food.judgment === '섭취 불가') {
      const [altRows] = await pool.query<RowDataPacket[]>(
        SQL_GET_ALTERNATIVE_FOODS,
        buildAlternativeFoodParams(
          tokenUserId,
          Number(food.category_id),
          foodId,
          food.prdkind,
          food.food_name,
        ),
      );
      alternatives = altRows;
    }

    await pool.query(SQL_INSERT_CHECK_HISTORY, [
      tokenUserId,
      foodId,
      food.judgment,
      tokenUserId,
      foodId,
    ]);

    const includeSql = hasValidAdminToken(req);
    const sqlQueries = includeSql
      ? [
          { title: '식품 단건 상세 및 맞춤형 판정', sql: SQL_GET_FOOD_DETAIL.trim() },
          { title: '식품 함유 알레르기 유발물질 및 겹침 여부', sql: SQL_GET_FOOD_ALLERGENS.trim() },
          ...(food.judgment === '섭취 불가'
            ? [
                {
                  title: '같은 분류 대체 안전 식품 5개 조회 (HAVING COUNT = 0)',
                  sql: SQL_GET_ALTERNATIVE_FOODS.trim(),
                },
              ]
            : []),
          {
            title: '식품 상세 조회 시 판정 이력(check_history) 기록 (10분 이내 동일 내역 생략)',
            sql: SQL_INSERT_CHECK_HISTORY.trim(),
          },
        ]
      : undefined;

    res.json({
      food,
      foodAllergens,
      allAllergens,
      alternatives,
      ...(includeSql ? { sqlQueries } : {}),
    });
  } catch (err) {
    sendDbError(res, err);
  }
});

app.get('/api/users/:id/history', requireUserAuth, async (req: AuthenticatedRequest, res) => {
  const requestedId = parsePositiveInt(req.params.id);
  if (!requestedId) {
    res.status(400).json({ error: '유효하지 않은 회원 번호입니다.' });
    return;
  }
  const tokenUserId = req.authUser!.user_id;
  if (requestedId !== tokenUserId) {
    res.status(403).json({
      error: '본인의 판정 기록만 조회할 수 있습니다.',
      code: 'FORBIDDEN',
    });
    return;
  }

  const rawResult = String(req.query.result ?? '').trim();
  const validResults = new Set(['섭취 가능', '섭취 불가', '판단 불가']);
  const resultFilter = validResults.has(rawResult) ? rawResult : '';
  const limitRaw = parsePositiveInt(req.query.limit) ?? 20;
  const limit = Math.min(200, Math.max(1, limitRaw));

  try {
    const pool = getPool();
    const [rows] = await pool.query<RowDataPacket[]>(SQL_GET_USER_HISTORY, [
      tokenUserId,
      resultFilter,
      resultFilter,
      limit,
    ]);
    res.json({ history: rows });
  } catch (err) {
    sendDbError(res, err);
  }
});

// ----------------------------------------------------------------------------
// 4. 응급 증상 / 대처 요령 / 근처 응급실
// ----------------------------------------------------------------------------
app.get('/api/symptoms', async (req, res) => {
  try {
    const pool = getPool();
    const [rows] = await pool.query<RowDataPacket[]>(SQL_GET_SYMPTOMS);
    res.json({
      symptoms: rows,
      ...(hasValidAdminToken(req)
        ? { sqlQueries: [{ title: '증상 체크리스트 및 심각도 조회', sql: SQL_GET_SYMPTOMS.trim() }] }
        : {}),
    });
  } catch (err) {
    sendDbError(res, err);
  }
});

app.get('/api/guides', async (req, res) => {
  const severityId = parsePositiveInt(req.query.severityId);
  try {
    const pool = getPool();
    const [rows] = await pool.query<RowDataPacket[]>(SQL_GET_ACTION_GUIDES, [
      severityId,
      severityId,
    ]);
    res.json({
      guides: rows,
      ...(hasValidAdminToken(req)
        ? {
            sqlQueries: [
              { title: '선택한 최대 심각도별 대처 요령 조회', sql: SQL_GET_ACTION_GUIDES.trim() },
            ],
          }
        : {}),
    });
  } catch (err) {
    sendDbError(res, err);
  }
});

app.get('/api/hospitals/nearby', async (req, res) => {
  const lat = Number.parseFloat(String(req.query.lat ?? ''));
  const lng = Number.parseFloat(String(req.query.lng ?? ''));
  const limitRaw = parsePositiveInt(req.query.limit) ?? 5;
  const limit = Math.min(20, Math.max(1, limitRaw));

  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    res.status(400).json({ error: '유효한 위도(lat)와 경도(lng)를 입력해 주세요.' });
    return;
  }

  try {
    const pool = getPool();
    const [rows] = await pool.query<RowDataPacket[]>(SQL_GET_NEARBY_HOSPITALS, [
      lat,
      lat,
      lng,
      limit,
    ]);
    res.json({
      hospitals: rows,
      origin: { lat, lng },
      ...(hasValidAdminToken(req)
        ? {
            sqlQueries: [
              {
                title: '하버사인 공식 거리순 응급의료기관 조회 (치과 제외)',
                sql: SQL_GET_NEARBY_HOSPITALS.trim(),
              },
            ],
          }
        : {}),
    });
  } catch (err) {
    sendDbError(res, err);
  }
});

// ----------------------------------------------------------------------------
// 4-1. 통계 화면 (/app/stats) — 토큰 user_id 전용, 타인 id 요청 시 403
// ----------------------------------------------------------------------------
app.get('/api/stats', requireUserAuth, async (req: AuthenticatedRequest, res) => {
  const tokenUserId = req.authUser!.user_id;
  if (req.query.userId !== undefined && String(req.query.userId).trim() !== '') {
    const requestedUserId = parsePositiveInt(req.query.userId);
    if (!requestedUserId || requestedUserId !== tokenUserId) {
      res.status(403).json({
        error: '로그인한 회원의 통계만 조회할 수 있습니다.',
        code: 'FORBIDDEN',
      });
      return;
    }
  }

  try {
    const pool = getPool();
    const [[categoryJudgments], [topAllergens], [manufacturerStatuses], [byAllergyStatus]] =
      await Promise.all([
        pool.query<RowDataPacket[]>(SQL_STATS_CATEGORY_JUDGMENT, [tokenUserId]),
        pool.query<RowDataPacket[]>(SQL_STATS_TOP_ALLERGENS),
        pool.query<RowDataPacket[]>(SQL_STATS_MANUFACTURER_ALLERGY_STATUS),
        pool.query<RowDataPacket[]>(SQL_STATS_BY_ALLERGY_STATUS),
      ]);

    res.json({
      userId: tokenUserId,
      categoryJudgments,
      topAllergens,
      manufacturerStatuses,
      byAllergyStatus,
      ...(hasValidAdminToken(req)
        ? {
            sqlQueries: [
              {
                title: '현재 회원 기준 분류별 섭취 가능/불가/판단 불가 개수와 비율',
                sql: SQL_STATS_CATEGORY_JUDGMENT.trim(),
              },
              {
                title: '표기 빈도 TOP 10 알레르기 유발물질',
                sql: SQL_STATS_TOP_ALLERGENS.trim(),
              },
              {
                title: '50개 이상 제품 보유 제조사별 알레르기 표기 상태 (알수없음 비율 순)',
                sql: SQL_STATS_MANUFACTURER_ALLERGY_STATUS.trim(),
              },
              {
                title: 'allergy_status별 식품 개수와 비율',
                sql: SQL_STATS_BY_ALLERGY_STATUS.trim(),
              },
            ],
          }
        : {}),
    });
  } catch (err) {
    sendDbError(res, err);
  }
});

// ----------------------------------------------------------------------------
// 5. 관리자 콘솔 (/api/admin/* — 모든 경로에 x-admin-token 인증 필수)
// ----------------------------------------------------------------------------

// 5-1. 대시보드: 테이블별 COUNT, food.allergy_status(CASE WHEN), 기타 분류 비율, 최근 7일 판정 수
app.get('/api/admin/dashboard', allowAdminReadOrToken, async (_req, res) => {
  try {
    const pool = getPool();
    const [[tableCounts], [statusRows], [etcRows], [recentSummaryRows], [recentDaily]] =
      await Promise.all([
        pool.query<RowDataPacket[]>(SQL_ADMIN_TABLE_COUNTS),
        pool.query<RowDataPacket[]>(SQL_ADMIN_DASHBOARD_STATUS_CASE),
        pool.query<RowDataPacket[]>(SQL_ADMIN_DASHBOARD_ETC_RATIO),
        pool.query<RowDataPacket[]>(SQL_ADMIN_RECENT_7D_CHECK_SUMMARY),
        pool.query<RowDataPacket[]>(SQL_ADMIN_RECENT_7D_CHECK_DAILY),
      ]);

    res.json({
      tableCounts,
      statusSummary: statusRows[0] ?? {
        total_count: 0,
        labeled_count: 0,
        none_count: 0,
        unknown_count: 0,
        labeled_pct: 0,
        none_pct: 0,
        unknown_pct: 0,
      },
      etcSummary: etcRows[0] ?? {
        total_count: 0,
        etc_count: 0,
        etc_pct: 0,
      },
      recent7dSummary: recentSummaryRows[0] ?? {
        total_count: 0,
        safe_count: 0,
        avoid_count: 0,
        unknown_count: 0,
      },
      recent7dDaily: recentDaily,
      sqlQueries: [
        { title: '전체 11개 테이블 행 수 집계 (COUNT)', sql: SQL_ADMIN_TABLE_COUNTS.trim() },
        {
          title: 'food.allergy_status별 개수·비율 (CASE WHEN)',
          sql: SQL_ADMIN_DASHBOARD_STATUS_CASE.trim(),
        },
        {
          title: "'기타' 분류 비율 집계",
          sql: SQL_ADMIN_DASHBOARD_ETC_RATIO.trim(),
        },
        {
          title: '최근 7일 판정 수 요약 (check_history)',
          sql: SQL_ADMIN_RECENT_7D_CHECK_SUMMARY.trim(),
        },
        {
          title: '최근 7일 일자별 판정 추이',
          sql: SQL_ADMIN_RECENT_7D_CHECK_DAILY.trim(),
        },
      ],
    });
  } catch (err) {
    sendDbError(res, err);
  }
});

// 5-2. 회원 관리: 목록(검색 + GROUP BY), 추가/수정/삭제, 알레르기 체크박스 트랜잭션 저장
app.get('/api/admin/users', allowAdminReadOrToken, async (req, res) => {
  const q = String(req.query.q ?? '').trim();
  const escapedQ = q.replace(/[\\%_]/g, '\\$&');
  const likeQ = `%${escapedQ}%`;

  try {
    const pool = getPool();
    const [[users], [allAllergens]] = await Promise.all([
      pool.query<RowDataPacket[]>(SQL_ADMIN_LIST_USERS, [q, likeQ, likeQ]),
      pool.query<RowDataPacket[]>(SQL_GET_ALLERGENS),
    ]);

    res.json({
      users,
      allAllergens,
      sqlQueries: [
        {
          title: '회원 목록 및 등록 알레르기 수 (GROUP BY)',
          sql: SQL_ADMIN_LIST_USERS.trim(),
        },
        { title: '알레르기 유발물질 22종 기준 목록', sql: SQL_GET_ALLERGENS.trim() },
      ],
    });
  } catch (err) {
    sendDbError(res, err);
  }
});

app.post('/api/admin/users', requireAdminToken, async (req, res) => {
  const rawName = (req.body as { user_name?: unknown })?.user_name;
  const rawEmail = (req.body as { email?: unknown })?.email;
  const userName = typeof rawName === 'string' ? rawName.trim() : '';
  const email = typeof rawEmail === 'string' ? rawEmail.trim() : '';

  if (!userName || userName.length > 50) {
    res.status(400).json({ error: '회원 이름은 1~50자로 입력해 주세요.' });
    return;
  }
  if (!email || email.length > 100 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    res.status(400).json({ error: '유효한 이메일 주소를 입력해 주세요.' });
    return;
  }

  try {
    const pool = getPool();
    const [result] = await pool.query(SQL_ADMIN_INSERT_USER, [userName, email]);
    const insertId = (result as { insertId?: number }).insertId ?? 0;
    const [rows] = await pool.query<RowDataPacket[]>(SQL_GET_USER_BY_ID, [insertId]);
    res.status(201).json({
      user: rows[0] ?? { user_id: insertId, user_name: userName, email, allergen_count: 0 },
      sqlQueries: [
        { title: '신규 회원 추가 (INSERT)', sql: SQL_ADMIN_INSERT_USER.trim() },
      ],
    });
  } catch (err) {
    sendDbError(res, err);
  }
});

app.put('/api/admin/users/:id', requireAdminToken, async (req, res) => {
  const userId = parsePositiveInt(req.params.id);
  if (!userId) {
    res.status(400).json({ error: '유효하지 않은 회원 번호입니다.' });
    return;
  }

  const rawName = (req.body as { user_name?: unknown })?.user_name;
  const rawEmail = (req.body as { email?: unknown })?.email;
  const userName = typeof rawName === 'string' ? rawName.trim() : '';
  const email = typeof rawEmail === 'string' ? rawEmail.trim() : '';

  if (!userName || userName.length > 50) {
    res.status(400).json({ error: '회원 이름은 1~50자로 입력해 주세요.' });
    return;
  }
  if (!email || email.length > 100 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    res.status(400).json({ error: '유효한 이메일 주소를 입력해 주세요.' });
    return;
  }

  try {
    const pool = getPool();
    const [result] = await pool.query(SQL_ADMIN_UPDATE_USER, [userName, email, userId]);
    const affected = (result as { affectedRows?: number }).affectedRows ?? 0;
    if (affected === 0) {
      res.status(404).json({ error: '해당 회원을 찾을 수 없습니다.' });
      return;
    }
    const [rows] = await pool.query<RowDataPacket[]>(SQL_GET_USER_BY_ID, [userId]);
    res.json({
      user: rows[0],
      sqlQueries: [
        { title: '회원 이름·이메일 수정 (UPDATE)', sql: SQL_ADMIN_UPDATE_USER.trim() },
      ],
    });
  } catch (err) {
    sendDbError(res, err);
  }
});

app.delete('/api/admin/users/:id', requireAdminToken, async (req, res) => {
  const userId = parsePositiveInt(req.params.id);
  if (!userId) {
    res.status(400).json({ error: '유효하지 않은 회원 번호입니다.' });
    return;
  }

  try {
    const pool = getPool();
    const [result] = await pool.query(SQL_ADMIN_DELETE_USER, [userId]);
    const affected = (result as { affectedRows?: number }).affectedRows ?? 0;
    if (affected === 0) {
      res.status(404).json({ error: '해당 회원을 찾을 수 없습니다.' });
      return;
    }
    deleteUserCredential(userId);
    res.json({
      ok: true,
      deletedUserId: userId,
      sqlQueries: [
        {
          title: '회원 삭제 (ON DELETE CASCADE로 알레르기·판정 기록 함께 삭제)',
          sql: SQL_ADMIN_DELETE_USER.trim(),
        },
      ],
    });
  } catch (err) {
    sendDbError(res, err);
  }
});

app.get('/api/admin/users/:id/allergens', allowAdminReadOrToken, async (req, res) => {
  const userId = parsePositiveInt(req.params.id);
  if (!userId) {
    res.status(400).json({ error: '유효하지 않은 회원 번호입니다.' });
    return;
  }

  try {
    const pool = getPool();
    const [[userRows], [allergens], [allAllergens]] = await Promise.all([
      pool.query<RowDataPacket[]>(SQL_GET_USER_BY_ID, [userId]),
      pool.query<RowDataPacket[]>(SQL_GET_USER_ALLERGENS, [userId]),
      pool.query<RowDataPacket[]>(SQL_GET_ALLERGENS),
    ]);
    if (userRows.length === 0) {
      res.status(404).json({ error: '해당 회원을 찾을 수 없습니다.' });
      return;
    }

    res.json({
      user: userRows[0],
      allergens,
      allAllergens,
      sqlQueries: [
        { title: '회원 보유 알레르기 목록 조회', sql: SQL_GET_USER_ALLERGENS.trim() },
      ],
    });
  } catch (err) {
    sendDbError(res, err);
  }
});

app.put('/api/admin/users/:id/allergens', requireAdminToken, async (req, res) => {
  const userId = parsePositiveInt(req.params.id);
  if (!userId) {
    res.status(400).json({ error: '유효하지 않은 회원 번호입니다.' });
    return;
  }

  const rawIds = (req.body as { allergenIds?: unknown })?.allergenIds;
  if (!Array.isArray(rawIds)) {
    res.status(400).json({ error: 'allergenIds 배열이 필요합니다.' });
    return;
  }

  const allergenIds = Array.from(
    new Set(
      rawIds
        .map((v) => Number.parseInt(String(v), 10))
        .filter((n) => Number.isFinite(n) && n > 0),
    ),
  );

  try {
    const pool = getPool();
    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();
      await conn.query(SQL_DELETE_USER_ALLERGENS, [userId]);
      for (const allergenId of allergenIds) {
        await conn.query(SQL_INSERT_USER_ALLERGEN, [userId, allergenId]);
      }
      await conn.commit();
    } catch (txErr) {
      await conn.rollback();
      throw txErr;
    } finally {
      conn.release();
    }

    const [updated] = await pool.query<RowDataPacket[]>(SQL_GET_USER_ALLERGENS, [userId]);
    res.json({
      userId,
      allergens: updated,
      sqlQueries: [
        {
          title: '회원 알레르기 트랜잭션 1단계: 기존 매핑 삭제',
          sql: SQL_DELETE_USER_ALLERGENS.trim(),
        },
        {
          title: '회원 알레르기 트랜잭션 2단계: 선택 매핑 등록',
          sql: SQL_INSERT_USER_ALLERGEN.trim(),
        },
      ],
    });
  } catch (err) {
    sendDbError(res, err);
  }
});

// 5-3. 회원으로 보기: 읽기 전용 미리보기 (check_history 기록 안 함)
app.get('/api/admin/preview/foods', allowAdminReadOrToken, async (req, res) => {
  const userId = parsePositiveInt(req.query.userId) ?? 0;
  const q = String(req.query.q ?? '').trim();
  const categoryId = parsePositiveInt(req.query.categoryId);
  const escapedQ = q.replace(/[\\%_]/g, '\\$&');
  const likeQ = `%${escapedQ}%`;

  try {
    const pool = getPool();
    const [[users], [categories]] = await Promise.all([
      pool.query<RowDataPacket[]>(SQL_ADMIN_LIST_USERS, ['', '', '']),
      pool.query<RowDataPacket[]>(SQL_GET_CATEGORIES),
    ]);

    const effectiveUserId =
      userId > 0
        ? userId
        : Number((users[0] as { user_id?: number } | undefined)?.user_id ?? 0);

    const [[userRows], [userAllergens], [items]] = await Promise.all([
      effectiveUserId > 0
        ? pool.query<RowDataPacket[]>(SQL_GET_USER_BY_ID, [effectiveUserId])
        : Promise.resolve([[] as RowDataPacket[]] as unknown as [RowDataPacket[]]),
      effectiveUserId > 0
        ? pool.query<RowDataPacket[]>(SQL_GET_USER_ALLERGENS, [effectiveUserId])
        : Promise.resolve([[] as RowDataPacket[]] as unknown as [RowDataPacket[]]),
      pool.query<RowDataPacket[]>(SQL_SEARCH_FOODS, [
        effectiveUserId,
        q,
        likeQ,
        categoryId,
        categoryId,
        0,
      ]),
    ]);

    res.json({
      users,
      selectedUser: userRows[0] ?? null,
      userAllergens,
      categories,
      items,
      sqlQueries: [
        { title: '선택 회원 보유 알레르기 조회', sql: SQL_GET_USER_ALLERGENS.trim() },
        {
          title: '읽기 전용 회원 기준 식품 판정 미리보기 (check_history 미기록)',
          sql: SQL_SEARCH_FOODS.trim(),
        },
      ],
    });
  } catch (err) {
    sendDbError(res, err);
  }
});

app.get('/api/admin/preview/foods/:id', allowAdminReadOrToken, async (req, res) => {
  const foodId = parsePositiveInt(req.params.id);
  const userId = parsePositiveInt(req.query.userId) ?? 0;
  if (!foodId) {
    res.status(400).json({ error: '유효하지 않은 식품 번호입니다.' });
    return;
  }

  try {
    const pool = getPool();
    const [detailRows] = await pool.query<RowDataPacket[]>(SQL_GET_FOOD_DETAIL, [
      userId,
      foodId,
    ]);
    if (detailRows.length === 0) {
      res.status(404).json({ error: '해당 식품을 찾을 수 없습니다.' });
      return;
    }

    const food = detailRows[0];
    const [[foodAllergens], [allAllergens]] = await Promise.all([
      pool.query<RowDataPacket[]>(SQL_GET_FOOD_ALLERGENS, [userId, foodId]),
      pool.query<RowDataPacket[]>(SQL_GET_ALLERGENS),
    ]);

    let alternatives: RowDataPacket[] = [];
    if (food.judgment === '섭취 불가') {
      const [altRows] = await pool.query<RowDataPacket[]>(
        SQL_GET_ALTERNATIVE_FOODS,
        buildAlternativeFoodParams(
          userId,
          Number(food.category_id),
          foodId,
          food.prdkind,
          food.food_name,
        ),
      );
      alternatives = altRows;
    }

    // 주의: 관리자 미리보기에서는 check_history를 INSERT 하지 않는다.
    const sqlQueries = [
      { title: '식품 단건 상세 및 회원 기준 판정 (읽기 전용)', sql: SQL_GET_FOOD_DETAIL.trim() },
      { title: '식품 함유 유발물질 및 회원 겹침 여부', sql: SQL_GET_FOOD_ALLERGENS.trim() },
    ];
    if (food.judgment === '섭취 불가') {
      sqlQueries.push({
        title: '대체 안전 식품 5개 조회 (HAVING COUNT = 0)',
        sql: SQL_GET_ALTERNATIVE_FOODS.trim(),
      });
    }

    res.json({
      food,
      foodAllergens,
      allAllergens,
      alternatives,
      sqlQueries,
    });
  } catch (err) {
    sendDbError(res, err);
  }
});

// 5-4. 식품 데이터: 페이지네이션(LIMIT/OFFSET 50), 분류·상태·키워드 필터, 원본 표기 및 food_allergen 상세
app.get('/api/admin/foods', allowAdminReadOrToken, async (req, res) => {
  const page = Math.max(1, parsePositiveInt(req.query.page) ?? 1);
  const pageSize = 50;
  const offset = (page - 1) * pageSize;
  const categoryId = parsePositiveInt(req.query.categoryId);
  const rawStatus = String(req.query.status ?? '').trim();
  const validStatuses = new Set(['표시', '없음', '알수없음']);
  const statusFilter = validStatuses.has(rawStatus) ? rawStatus : '';
  const q = String(req.query.q ?? '').trim();
  const escapedQ = q.replace(/[\\%_]/g, '\\$&');
  const likeQ = `%${escapedQ}%`;

  try {
    const pool = getPool();
    const [[countRows], [items], [categories]] = await Promise.all([
      pool.query<RowDataPacket[]>(SQL_ADMIN_COUNT_FOODS, [
        categoryId,
        categoryId,
        statusFilter,
        statusFilter,
        q,
        likeQ,
        likeQ,
        likeQ,
      ]),
      pool.query<RowDataPacket[]>(SQL_ADMIN_LIST_FOODS, [
        categoryId,
        categoryId,
        statusFilter,
        statusFilter,
        q,
        likeQ,
        likeQ,
        likeQ,
        pageSize,
        offset,
      ]),
      pool.query<RowDataPacket[]>(SQL_GET_CATEGORIES),
    ]);

    const totalCount = Number((countRows[0] as { total_count?: number } | undefined)?.total_count ?? 0);
    const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));

    res.json({
      items,
      totalCount,
      page,
      pageSize,
      totalPages,
      categories,
      sqlQueries: [
        { title: '필터 조건별 전체 식품 수 조회', sql: SQL_ADMIN_COUNT_FOODS.trim() },
        {
          title: '식품 목록 페이지네이션 (LIMIT 50 OFFSET ?)',
          sql: SQL_ADMIN_LIST_FOODS.trim(),
        },
      ],
    });
  } catch (err) {
    sendDbError(res, err);
  }
});

app.get('/api/admin/foods/:id', allowAdminReadOrToken, async (req, res) => {
  const foodId = parsePositiveInt(req.params.id);
  if (!foodId) {
    res.status(400).json({ error: '유효하지 않은 식품 번호입니다.' });
    return;
  }

  try {
    const pool = getPool();
    const [[detailRows], [foodAllergens]] = await Promise.all([
      pool.query<RowDataPacket[]>(SQL_ADMIN_GET_FOOD_RAW_DETAIL, [foodId]),
      pool.query<RowDataPacket[]>(SQL_GET_FOOD_ALLERGENS, [0, foodId]),
    ]);

    if (detailRows.length === 0) {
      res.status(404).json({ error: '해당 식품을 찾을 수 없습니다.' });
      return;
    }

    res.json({
      food: detailRows[0],
      foodAllergens,
      sqlQueries: [
        {
          title: '식품 단건 원본 표기(allergy_raw) 상세 조회',
          sql: SQL_ADMIN_GET_FOOD_RAW_DETAIL.trim(),
        },
        { title: 'food_allergen 매핑 목록 조회', sql: SQL_GET_FOOD_ALLERGENS.trim() },
      ],
    });
  } catch (err) {
    sendDbError(res, err);
  }
});

// 5-5. 통계: 선택한 회원 기준 분류별 비율 + TOP 10 알레르기 + 제조사별 알레르기 표기 상태
app.get('/api/admin/analytics', allowAdminReadOrToken, async (req, res) => {
  const requestedUserId = parsePositiveInt(req.query.userId) ?? 0;

  try {
    const pool = getPool();
    const [users] = await pool.query<RowDataPacket[]>(SQL_ADMIN_LIST_USERS, ['', '', '']);
    const selectedUserId =
      requestedUserId > 0
        ? requestedUserId
        : Number((users[0] as { user_id?: number } | undefined)?.user_id ?? 0);

    const [
      [categoryJudgments],
      [topAllergens],
      [manufacturerStatuses],
      [byAllergyStatus],
      [selectedUserAllergens],
      [hospitalCountRows],
    ] = await Promise.all([
      pool.query<RowDataPacket[]>(SQL_STATS_CATEGORY_JUDGMENT, [selectedUserId]),
      pool.query<RowDataPacket[]>(SQL_STATS_TOP_ALLERGENS),
      pool.query<RowDataPacket[]>(SQL_STATS_MANUFACTURER_ALLERGY_STATUS),
      pool.query<RowDataPacket[]>(SQL_STATS_BY_ALLERGY_STATUS),
      pool.query<RowDataPacket[]>(SQL_GET_USER_ALLERGENS, [selectedUserId]),
      pool.query<RowDataPacket[]>('SELECT COUNT(*) AS hospital_count FROM hospital'),
    ]);

    const statusRows = byAllergyStatus as Array<{ allergy_status: string; food_count: number }>;
    let totalFoods = 0;
    let identifiableFoods = 0;
    for (const row of statusRows) {
      const cnt = Number(row.food_count ?? 0);
      totalFoods += cnt;
      if (row.allergy_status === '표시' || row.allergy_status === '없음') {
        identifiableFoods += cnt;
      }
    }
    const identifiablePct =
      totalFoods > 0 ? Math.round((identifiableFoods * 1000) / totalFoods) / 10 : 0;
    const totalHospitals = Number(
      (hospitalCountRows[0] as { hospital_count?: number } | undefined)?.hospital_count ?? 0,
    );
    const totalUsers = users.length;
    const selectedUserAllergenIds = (
      selectedUserAllergens as Array<{ allergen_id: number }>
    ).map((a) => Number(a.allergen_id));

    res.json({
      users,
      selectedUserId,
      selectedUserAllergenIds,
      summary: {
        totalFoods,
        identifiablePct,
        totalHospitals,
        totalUsers,
      },
      categoryJudgments,
      topAllergens,
      manufacturerStatuses,
      byAllergyStatus,
      sqlQueries: [
        {
          title: '선택 회원 기준 분류별 섭취 가능/불가/판단 불가 비율',
          sql: SQL_STATS_CATEGORY_JUDGMENT.trim(),
        },
        {
          title: '표기 빈도 TOP 10 알레르기 유발물질',
          sql: SQL_STATS_TOP_ALLERGENS.trim(),
        },
        {
          title: '50개 이상 제품 보유 제조사별 알레르기 표기 상태 (알수없음 비율 순)',
          sql: SQL_STATS_MANUFACTURER_ALLERGY_STATUS.trim(),
        },
        {
          title: 'allergy_status별 식품 개수와 비율',
          sql: SQL_STATS_BY_ALLERGY_STATUS.trim(),
        },
      ],
    });
  } catch (err) {
    sendDbError(res, err);
  }
});

// 5-6. 판정 로그: check_history + users + food JOIN, 회원·결과·기간 필터
app.get('/api/admin/logs', allowAdminReadOrToken, async (req, res) => {
  const userId = parsePositiveInt(req.query.userId);
  const rawResult = String(req.query.result ?? '').trim();
  const validResults = new Set(['섭취 가능', '섭취 불가', '판단 불가']);
  const resultFilter = validResults.has(rawResult) ? rawResult : '';
  const days = parsePositiveInt(req.query.days);
  const page = Math.max(1, parsePositiveInt(req.query.page) ?? 1);
  const pageSize = 50;
  const offset = (page - 1) * pageSize;

  try {
    const pool = getPool();
    const [[countRows], [logs], [users]] = await Promise.all([
      pool.query<RowDataPacket[]>(SQL_ADMIN_COUNT_CHECK_LOGS, [
        userId,
        userId,
        resultFilter,
        resultFilter,
        days,
        days,
      ]),
      pool.query<RowDataPacket[]>(SQL_ADMIN_LIST_CHECK_LOGS, [
        userId,
        userId,
        resultFilter,
        resultFilter,
        days,
        days,
        pageSize,
        offset,
      ]),
      pool.query<RowDataPacket[]>(SQL_ADMIN_LIST_USERS, ['', '', '']),
    ]);

    const totalCount = Number((countRows[0] as { total_count?: number } | undefined)?.total_count ?? 0);
    const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));

    res.json({
      logs,
      totalCount,
      page,
      pageSize,
      totalPages,
      users,
      sqlQueries: [
        { title: '필터 조건별 판정 로그 건수 조회', sql: SQL_ADMIN_COUNT_CHECK_LOGS.trim() },
        {
          title: '판정 로그 목록 조회 (check_history + users + food JOIN)',
          sql: SQL_ADMIN_LIST_CHECK_LOGS.trim(),
        },
      ],
    });
  } catch (err) {
    sendDbError(res, err);
  }
});

// 5-7. 응급실: hospital 목록, 시도별 개수(GROUP BY sido), er_level별 개수
app.get('/api/admin/hospitals', allowAdminReadOrToken, async (req, res) => {
  const sido = String(req.query.sido ?? '').trim();
  const erLevel = String(req.query.erLevel ?? '').trim();
  const q = String(req.query.q ?? '').trim();
  const escapedQ = q.replace(/[\\%_]/g, '\\$&');
  const likeQ = `%${escapedQ}%`;
  const page = Math.max(1, parsePositiveInt(req.query.page) ?? 1);
  const pageSize = 50;
  const offset = (page - 1) * pageSize;

  try {
    const pool = getPool();
    const [[bySido], [byErLevel], [countRows], [hospitals]] = await Promise.all([
      pool.query<RowDataPacket[]>(SQL_ADMIN_STATS_HOSPITALS_BY_SIDO),
      pool.query<RowDataPacket[]>(SQL_ADMIN_STATS_HOSPITALS_BY_ER_LEVEL),
      pool.query<RowDataPacket[]>(SQL_ADMIN_COUNT_HOSPITALS, [
        sido,
        sido,
        erLevel,
        erLevel,
        q,
        likeQ,
        likeQ,
      ]),
      pool.query<RowDataPacket[]>(SQL_ADMIN_LIST_HOSPITALS, [
        sido,
        sido,
        erLevel,
        erLevel,
        q,
        likeQ,
        likeQ,
        pageSize,
        offset,
      ]),
    ]);

    const totalCount = Number((countRows[0] as { total_count?: number } | undefined)?.total_count ?? 0);
    const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));

    res.json({
      hospitals,
      totalCount,
      page,
      pageSize,
      totalPages,
      bySido,
      byErLevel,
      sqlQueries: [
        { title: '시도별 응급의료기관 수 (GROUP BY sido)', sql: SQL_ADMIN_STATS_HOSPITALS_BY_SIDO.trim() },
        {
          title: '응급의료기관 구분(er_level)별 개수 (GROUP BY er_level)',
          sql: SQL_ADMIN_STATS_HOSPITALS_BY_ER_LEVEL.trim(),
        },
        { title: '응급실 목록 필터·페이지네이션 조회', sql: SQL_ADMIN_LIST_HOSPITALS.trim() },
      ],
    });
  } catch (err) {
    sendDbError(res, err);
  }
});

// 5-8. 데이터 동기화 & 레거시 관리자 통계
app.post('/api/admin/sync/foods', requireAdminToken, (req, res) => {
  if (!isDbConfigured()) {
    res.status(503).json({ error: '데이터베이스 연결 설정이 먼저 필요합니다.' });
    return;
  }
  const result = startFoodSync();
  res.status(result.started ? 202 : 409).json({
    ...result,
    status: getSyncStatus(),
  });
});

app.post('/api/admin/sync/hospitals', requireAdminToken, (req, res) => {
  if (!isDbConfigured()) {
    res.status(503).json({ error: '데이터베이스 연결 설정이 먼저 필요합니다.' });
    return;
  }
  const result = startHospitalSync();
  res.status(result.started ? 202 : 409).json({
    ...result,
    status: getSyncStatus(),
  });
});

app.get('/api/admin/sync/status', allowAdminReadOrToken, (_req, res) => {
  res.json({
    ...getSyncStatus(),
    sqlQueries: [
      { title: 'HACCP 식품 UPSERT (POST /api/admin/sync/foods)', sql: SQL_UPSERT_FOOD.trim() },
      { title: 'report_no 기준 food_id 조회', sql: SQL_GET_FOOD_ID_BY_REPORT_NO.trim() },
      {
        title: '식품 알레르기 매핑 갱신 (삭제 후 재등록)',
        sql: `${SQL_DELETE_FOOD_ALLERGENS.trim()}\n${SQL_INSERT_FOOD_ALLERGEN.trim()}`,
      },
      {
        title: '국립중앙의료원 응급의료기관 UPSERT (POST /api/admin/sync/hospitals)',
        sql: SQL_UPSERT_HOSPITAL.trim(),
      },
    ],
  });
});

// 5-9. 식품공전 대분류(13종) 재설계 & 재매핑 (데이터 동기화 메뉴에서 실행)
app.get('/api/admin/categories/remap-preview', allowAdminReadOrToken, async (_req, res) => {
  try {
    const pool = getPool();
    const [[etcRows], [topEtcPrdkind], [categoryDistribution]] = await Promise.all([
      pool.query<RowDataPacket[]>(SQL_ADMIN_DASHBOARD_ETC_RATIO),
      pool.query<RowDataPacket[]>(SQL_ADMIN_TOP_ETC_PRDKIND),
      pool.query<RowDataPacket[]>(SQL_ADMIN_STATS_BY_CATEGORY),
    ]);

    res.json({
      etcSummary: etcRows[0] ?? { total_count: 0, etc_count: 0, etc_pct: 0 },
      topEtcPrdkind,
      categoryDistribution,
      mappingTable: PRDKIND_CATEGORY_TABLE,
      sqlQueries: [
        { title: "'기타'/'기타식품류' 분류 비율 집계", sql: SQL_ADMIN_DASHBOARD_ETC_RATIO.trim() },
        {
          title: "'기타'/'기타식품류' 분류의 원본 prdkind 상위 유형 집계 (GROUP BY)",
          sql: SQL_ADMIN_TOP_ETC_PRDKIND.trim(),
        },
        { title: '식품 분류별 건수 집계', sql: SQL_ADMIN_STATS_BY_CATEGORY.trim() },
      ],
    });
  } catch (err) {
    sendDbError(res, err);
  }
});

app.post('/api/admin/categories/remap', requireAdminToken, async (_req, res) => {
  try {
    const pool = getPool();
    const [[beforeEtcRows], [beforeCategoryDistribution]] = await Promise.all([
      pool.query<RowDataPacket[]>(SQL_ADMIN_DASHBOARD_ETC_RATIO),
      pool.query<RowDataPacket[]>(SQL_ADMIN_STATS_BY_CATEGORY),
    ]);
    const beforeEtcSummary = beforeEtcRows[0] ?? {
      total_count: 0,
      etc_count: 0,
      etc_pct: 0,
    };

    const conn = await pool.getConnection();
    let changedRows = 0;

    try {
      await conn.beginTransaction();
      await conn.query(SQL_ADMIN_RENAME_BASE_CATEGORIES);
      await conn.query(SQL_ADMIN_INSERT_EXTRA_CATEGORIES);
      const [updateResult] = await conn.query(SQL_ADMIN_REMAP_FOOD_CATEGORIES);
      const info = updateResult as { changedRows?: number; affectedRows?: number };
      changedRows = Number(info.changedRows ?? info.affectedRows ?? 0);
      await conn.commit();
    } catch (txErr) {
      await conn.rollback();
      throw txErr;
    } finally {
      conn.release();
    }

    const [[etcRows], [topEtcPrdkind], [categoryDistribution]] = await Promise.all([
      pool.query<RowDataPacket[]>(SQL_ADMIN_DASHBOARD_ETC_RATIO),
      pool.query<RowDataPacket[]>(SQL_ADMIN_TOP_ETC_PRDKIND),
      pool.query<RowDataPacket[]>(SQL_ADMIN_STATS_BY_CATEGORY),
    ]);

    res.json({
      changedRows,
      beforeEtcSummary,
      beforeCategoryDistribution,
      etcSummary: etcRows[0] ?? { total_count: 0, etc_count: 0, etc_pct: 0 },
      topEtcPrdkind,
      categoryDistribution,
      mappingTable: PRDKIND_CATEGORY_TABLE,
      sqlQueries: [
        {
          title: '재매핑 전·후 비교용 기타 분류 비율 집계',
          sql: SQL_ADMIN_DASHBOARD_ETC_RATIO.trim(),
        },
        {
          title: '재매핑 전·후 비교용 분류별 식품 건수 집계',
          sql: SQL_ADMIN_STATS_BY_CATEGORY.trim(),
        },
        {
          title: '기존 food_category 1~9번 ID 유지 및 식품공전 대분류명 변경 (UPDATE)',
          sql: SQL_ADMIN_RENAME_BASE_CATEGORIES.trim(),
        },
        {
          title: '식품공전 대분류 13종 중 신규 분류 추가 등록 (INSERT IGNORE)',
          sql: SQL_ADMIN_INSERT_EXTRA_CATEGORIES.trim(),
        },
        {
          title: '정확한 prdkind 값 목록(IN) 기준 전체 식품 category_id 재매핑 (UPDATE)',
          sql: SQL_ADMIN_REMAP_FOOD_CATEGORIES.trim(),
        },
        {
          title: "'기타식품류'의 원본 prdkind 상위 유형 재집계 (GROUP BY)",
          sql: SQL_ADMIN_TOP_ETC_PRDKIND.trim(),
        },
      ],
    });
  } catch (err) {
    sendDbError(res, err);
  }
});

app.get('/api/admin/stats', allowAdminReadOrToken, async (_req, res) => {
  try {
    const pool = getPool();
    const [tableCounts] = await pool.query<RowDataPacket[]>(SQL_ADMIN_TABLE_COUNTS);
    const [byStatus] = await pool.query<RowDataPacket[]>(SQL_ADMIN_STATS_BY_STATUS);
    const [byCategory] = await pool.query<RowDataPacket[]>(SQL_ADMIN_STATS_BY_CATEGORY);
    const [byAllergen] = await pool.query<RowDataPacket[]>(SQL_ADMIN_STATS_BY_ALLERGEN);
    const [hospitalsBySido] = await pool.query<RowDataPacket[]>(SQL_ADMIN_STATS_HOSPITALS_BY_SIDO);

    res.json({
      tableCounts,
      byStatus,
      byCategory,
      byAllergen,
      hospitalsBySido,
    });
  } catch (err) {
    sendDbError(res, err);
  }
});

// 5-10. 이용자 화면 SQL 아카이브 (server/queries.ts 상수 그대로 반환)
app.get('/api/admin/user-sql', allowAdminReadOrToken, (_req, res) => {
  res.json({
    screens: [
      {
        screenKey: 'search',
        title: '식품 검색·판정',
        route: '/app/search',
        description:
          '식품명 LIKE 검색, 분류 필터, 회원 알레르기 기반 판정 계산 및 결과 건수 집계를 수행합니다.',
        queries: [
          {
            title: "식품 분류 칩 조회 ('기타' 맨 마지막 정렬)",
            constantName: 'SQL_GET_PUBLIC_CATEGORIES',
            sql: SQL_GET_PUBLIC_CATEGORIES.trim(),
          },
          {
            title: '검색·분류 조건 전체 건수 및 판정별 개수 COUNT 집계',
            constantName: 'SQL_COUNT_USER_SEARCH_FOODS',
            sql: SQL_COUNT_USER_SEARCH_FOODS.trim(),
          },
          {
            title: '식품명 LIKE 검색, SQL 알레르기 판정 및 LIMIT/OFFSET 더 보기 조회',
            constantName: 'SQL_SEARCH_USER_FOODS',
            sql: SQL_SEARCH_USER_FOODS.trim(),
          },
        ],
      },
      {
        screenKey: 'detail',
        title: '식품 상세 판정',
        route: '/app/food/:id',
        description:
          '단건 식품 상세 정보와 맞춤형 판정을 계산하고, 22종 대조 결과 및 판정 이력을 기록합니다.',
        queries: [
          {
            title: '식품 단건 상세 및 맞춤형 판정',
            constantName: 'SQL_GET_FOOD_DETAIL',
            sql: SQL_GET_FOOD_DETAIL.trim(),
          },
          {
            title: '식품 함유 알레르기 유발물질 및 회원 겹침 여부',
            constantName: 'SQL_GET_FOOD_ALLERGENS',
            sql: SQL_GET_FOOD_ALLERGENS.trim(),
          },
          {
            title: '식품 상세 조회 시 판정 이력(check_history) 기록 (10분 이내 동일 내역 생략)',
            constantName: 'SQL_INSERT_CHECK_HISTORY',
            sql: SQL_INSERT_CHECK_HISTORY.trim(),
          },
        ],
      },
      {
        screenKey: 'alternatives',
        title: '대체 식품 추천',
        route: '/app/food/:id (섭취 불가 시)',
        description:
          '같은 분류에서 내 알레르기 물질이 0개인 제품을 동일 유형·공통 단어·표시 상태 순으로 최대 5개 추천합니다.',
        queries: [
          {
            title: '같은 분류 대체 안전 식품 최대 5개 추천 (HAVING COUNT = 0)',
            constantName: 'SQL_GET_ALTERNATIVE_FOODS',
            sql: SQL_GET_ALTERNATIVE_FOODS.trim(),
          },
        ],
      },
      {
        screenKey: 'history',
        title: '내 기록',
        route: '/app/history · /app',
        description:
          '회원이 확인한 식품 판정 이력을 판정 결과 필터(전체/섭취 불가/판단 불가/섭취 가능)와 함께 최신순으로 조회합니다.',
        queries: [
          {
            title: '회원 식품 판정 이력(check_history) 최신순 조회',
            constantName: 'SQL_GET_USER_HISTORY',
            sql: SQL_GET_USER_HISTORY.trim(),
          },
        ],
      },
      {
        screenKey: 'hospitals',
        title: '가까운 응급실(Haversine)',
        route: '/app/sos',
        description:
          '현재 좌표와 응급의료기관 좌표 간 하버사인(Haversine) 구면 거리를 계산해 치과를 제외한 가까운 응급실을 조회합니다.',
        queries: [
          {
            title: '하버사인 공식 거리순 응급의료기관 조회 (치과 제외)',
            constantName: 'SQL_GET_NEARBY_HOSPITALS',
            sql: SQL_GET_NEARBY_HOSPITALS.trim(),
          },
        ],
      },
      {
        screenKey: 'stats',
        title: '이용자 통계',
        route: '/app/stats',
        description:
          '회원 기준 분류별 판정 비율, 표기 빈도 TOP 10 유발물질, 50개 이상 제조사별·상태별 분포를 집계합니다.',
        queries: [
          {
            title: '현재 회원 기준 분류별 섭취 가능/불가/판단 불가 개수와 비율',
            constantName: 'SQL_STATS_CATEGORY_JUDGMENT',
            sql: SQL_STATS_CATEGORY_JUDGMENT.trim(),
          },
          {
            title: '표기 빈도 TOP 10 알레르기 유발물질',
            constantName: 'SQL_STATS_TOP_ALLERGENS',
            sql: SQL_STATS_TOP_ALLERGENS.trim(),
          },
          {
            title: '50개 이상 제품 보유 제조사별 알레르기 표기 상태 (알수없음 비율 순)',
            constantName: 'SQL_STATS_MANUFACTURER_ALLERGY_STATUS',
            sql: SQL_STATS_MANUFACTURER_ALLERGY_STATUS.trim(),
          },
          {
            title: 'allergy_status별 식품 개수와 비율',
            constantName: 'SQL_STATS_BY_ALLERGY_STATUS',
            sql: SQL_STATS_BY_ALLERGY_STATUS.trim(),
          },
        ],
      },
    ],
  });
});

// ----------------------------------------------------------------------------
// Vite Dev Middleware / Production Static Serving
// ----------------------------------------------------------------------------
function resolveListenPort(): number {
  const portArgIdx = process.argv.indexOf('--port');
  if (portArgIdx !== -1 && process.argv[portArgIdx + 1]) {
    const parsedArg = Number.parseInt(process.argv[portArgIdx + 1], 10);
    if (Number.isFinite(parsedArg) && parsedArg > 0) return parsedArg;
  }
  if (process.env.NODE_ENV !== 'development' && process.env.npm_lifecycle_event !== 'dev') {
    const envPort = Number.parseInt(process.env.PORT ?? '', 10);
    if (Number.isFinite(envPort) && envPort > 0) return envPort;
  }
  return 3000;
}

async function startServer() {
  const distDir = path.resolve(__dirname, 'dist');
  const distIndexFile = path.join(distDir, 'index.html');
  const isDevLifecycle =
    process.env.NODE_ENV === 'development' || process.env.npm_lifecycle_event === 'dev';
  const isProd =
    process.env.NODE_ENV === 'production' || (!isDevLifecycle && fs.existsSync(distIndexFile));

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distDir));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api')) {
        next();
        return;
      }
      if (fs.existsSync(distIndexFile)) {
        res.sendFile(distIndexFile);
      } else {
        res.status(404).send('빌드된 프론트엔드 파일(dist/index.html)이 없습니다.');
      }
    });
  }

  const PORT = resolveListenPort();
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`알레르기 체크 서버가 포트 ${PORT}에서 실행 중입니다.`);
  });
}

startServer().catch((err) => {
  console.error('서버 시작 중 치명적 오류가 발생했습니다:', err);
  process.exit(1);
});
