import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { JWT_SECRET } from './config.ts';
import { db } from './db.ts';

export interface UserPreferences {
  defaultRetrievalMethod: 'hybrid' | 'dense' | 'bm25';
  defaultTopK: number;
  enableReranker: boolean;
  citationStyle: 'bracket_page' | 'apa_inline';
}

export const DEFAULT_PREFERENCES: UserPreferences = {
  defaultRetrievalMethod: 'hybrid',
  defaultTopK: 6,
  enableReranker: true,
  citationStyle: 'bracket_page',
};

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  preferences: UserPreferences;
  created_at: string;
}

export interface AuthenticatedRequest extends Request {
  user?: AuthUser;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const parts = stored.split(':');
  if (parts.length !== 2) return false;
  const [salt, hashHex] = parts;
  const expected = Buffer.from(hashHex, 'hex');
  const actual = crypto.scryptSync(password, salt, 64);
  if (expected.length !== actual.length) return false;
  return crypto.timingSafeEqual(expected, actual);
}

export function signToken(userId: string, email: string): string {
  return jwt.sign({ sub: userId, email }, JWT_SECRET, { expiresIn: '7d' });
}

export function parsePreferences(raw: string | undefined): UserPreferences {
  if (!raw) return { ...DEFAULT_PREFERENCES };
  try {
    const parsed = JSON.parse(raw);
    return { ...DEFAULT_PREFERENCES, ...parsed };
  } catch {
    return { ...DEFAULT_PREFERENCES };
  }
}

export function setSessionCookie(res: Response, token: string): void {
  const isHttps = process.env.NODE_ENV === 'production' || Boolean(process.env.APP_URL?.startsWith('https://'));
  res.cookie('rm_session', token, {
    httpOnly: true,
    secure: isHttps,
    sameSite: isHttps ? 'none' : 'lax',
    partitioned: isHttps,
    maxAge: 7 * 24 * 60 * 60 * 1000,
    path: '/',
  });
}

export function clearSessionCookie(res: Response): void {
  const isHttps = process.env.NODE_ENV === 'production' || Boolean(process.env.APP_URL?.startsWith('https://'));
  res.clearCookie('rm_session', {
    httpOnly: true,
    secure: isHttps,
    sameSite: isHttps ? 'none' : 'lax',
    partitioned: isHttps,
    path: '/',
  });
}

function extractCookieToken(req: Request): string | null {
  const cookieHeader = req.headers.cookie;
  if (!cookieHeader) return null;
  const pairs = cookieHeader.split(';');
  for (const pair of pairs) {
    const idx = pair.indexOf('=');
    if (idx === -1) continue;
    const key = pair.slice(0, idx).trim();
    const val = pair.slice(idx + 1).trim();
    if (key === 'rm_session' && val) {
      return decodeURIComponent(val);
    }
  }
  return null;
}

export function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  let token: string | null = null;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    token = authHeader.slice(7).trim();
  } else {
    token = extractCookieToken(req);
  }

  if (!token) {
    res.status(401).json({ detail: 'Authentication required. Please sign in.' });
    return;
  }

  try {
    const payload = jwt.verify(token, JWT_SECRET) as { sub?: string };
    if (!payload.sub) {
      res.status(401).json({ detail: 'Invalid authentication token.' });
      return;
    }

    const row = db
      .prepare(`SELECT id, name, email, preferences_json, created_at FROM users WHERE id = ?`)
      .get(payload.sub) as
      | { id: string; name: string; email: string; preferences_json: string; created_at: string }
      | undefined;

    if (!row) {
      res.status(401).json({ detail: 'User session no longer exists.' });
      return;
    }

    req.user = {
      id: row.id,
      name: row.name,
      email: row.email,
      preferences: parsePreferences(row.preferences_json),
      created_at: row.created_at,
    };
    next();
  } catch {
    res.status(401).json({ detail: 'Session expired or invalid. Please sign in again.' });
  }
}
