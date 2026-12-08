import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

interface StoredCredential {
  salt: string;
  hash: string;
  createdAt: string;
}

type CredentialStore = Record<string, StoredCredential>;

const DATA_DIR = path.resolve(process.cwd(), '.data');
const CREDENTIALS_FILE = path.join(DATA_DIR, 'user-credentials.json');

function ensureStoreLoaded(): CredentialStore {
  try {
    if (!fs.existsSync(CREDENTIALS_FILE)) {
      return {};
    }
    const raw = fs.readFileSync(CREDENTIALS_FILE, 'utf8');
    if (!raw.trim()) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return {};
    }
    return parsed as CredentialStore;
  } catch {
    return {};
  }
}

function writeStoreAtomic(store: CredentialStore): void {
  fs.mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 });
  const tempPath = `${CREDENTIALS_FILE}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tempPath, JSON.stringify(store, null, 2), {
    encoding: 'utf8',
    mode: 0o600,
  });
  fs.renameSync(tempPath, CREDENTIALS_FILE);
}

export function hasUserCredential(userId: number): boolean {
  if (!Number.isInteger(userId) || userId <= 0) return false;
  const store = ensureStoreLoaded();
  const entry = store[String(userId)];
  return Boolean(entry && typeof entry.salt === 'string' && typeof entry.hash === 'string');
}

export function setUserPassword(userId: number, password: string): void {
  if (!Number.isInteger(userId) || userId <= 0) {
    throw new Error('유효하지 않은 회원 번호입니다.');
  }
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');

  const store = ensureStoreLoaded();
  store[String(userId)] = {
    salt,
    hash: derived,
    createdAt: new Date().toISOString(),
  };
  writeStoreAtomic(store);
}

export function verifyUserPassword(userId: number, password: string): boolean {
  if (!Number.isInteger(userId) || userId <= 0) return false;
  const store = ensureStoreLoaded();
  const entry = store[String(userId)];
  if (!entry || !entry.salt || !entry.hash) {
    return false;
  }

  try {
    const expected = Buffer.from(entry.hash, 'hex');
    const actual = crypto.scryptSync(password, entry.salt, 64);
    if (expected.length !== actual.length) return false;
    return crypto.timingSafeEqual(expected, actual);
  } catch {
    return false;
  }
}

export function deleteUserCredential(userId: number): void {
  if (!Number.isInteger(userId) || userId <= 0) return;
  const store = ensureStoreLoaded();
  const key = String(userId);
  if (!(key in store)) return;
  delete store[key];
  writeStoreAtomic(store);
}
