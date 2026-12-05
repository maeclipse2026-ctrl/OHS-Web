import type { Request, Response, NextFunction } from 'express';
import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import { config, type AdminPermission } from '../config';
import { dbStore, type AdminRecord, type UserRecord } from '../db/store';
import { extensionsStore } from '../db/extensionsStore';

export const ADMIN_COOKIE_NAME = 'school_admin_token';
export const STUDENT_COOKIE_NAME = 'school_student_token';

export interface AuthedRequest extends Request {
  admin?: AdminRecord;
  student?: UserRecord;
  tokenJti?: string;
  tokenExpMs?: number;
}

function isSecureRequest(req: Request): boolean {
  return req.secure || req.headers['x-forwarded-proto'] === 'https' || config.isProd;
}

export function setHttpOnlyCookie(req: Request, res: Response, name: string, token: string, maxAgeMs: number) {
  const secure = isSecureRequest(req);
  res.cookie(name, token, {
    httpOnly: true,
    secure,
    sameSite: secure ? 'none' : 'lax',
    maxAge: maxAgeMs,
    path: '/',
  });
}

export function clearHttpOnlyCookie(req: Request, res: Response, name: string) {
  const secure = isSecureRequest(req);
  res.clearCookie(name, {
    httpOnly: true,
    secure,
    sameSite: secure ? 'none' : 'lax',
    path: '/',
  });
}

export function extractBearerToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    return token.length > 10 ? token : null;
  }
  return null;
}

export function signAdminToken(adminId: string): string {
  const jti = crypto.randomBytes(12).toString('hex');
  return jwt.sign({ sub: adminId, typ: 'admin', jti }, config.jwtSecret, {
    expiresIn: config.jwtExpiresIn as jwt.SignOptions['expiresIn'],
  });
}

export function signStudentToken(userId: string, sessionId: string): string {
  const jti = crypto.randomBytes(12).toString('hex');
  return jwt.sign({ sub: userId, sid: sessionId, typ: 'student', jti }, config.jwtSecret, {
    expiresIn: `${config.sessionIdleDays}d` as jwt.SignOptions['expiresIn'],
  });
}

export async function revokeTokenString(token: string | null | undefined): Promise<void> {
  if (!token) return;
  try {
    const payload = jwt.verify(token, config.jwtSecret) as { jti?: string; exp?: number };
    if (payload.jti) {
      const expMs = payload.exp ? payload.exp * 1000 : Date.now() + 30 * 24 * 60 * 60 * 1000;
      await extensionsStore.revokeToken(payload.jti, expMs);
    }
  } catch {
    // Already invalid or expired
  }
}

export async function verifyStudentTokenString(token: string): Promise<{
  student: UserRecord;
  jti?: string;
  expMs?: number;
} | null> {
  try {
    const payload = jwt.verify(token, config.jwtSecret) as {
      sub: string;
      sid: string;
      typ: string;
      jti?: string;
      exp?: number;
    };
    if (payload.typ !== 'student') return null;
    if (payload.jti && (await extensionsStore.isTokenRevoked(payload.jti))) return null;
    const user = await dbStore.findUserById(payload.sub);
    if (!user || !user.activeSessionId || user.activeSessionId !== payload.sid) return null;
    const idleLimitMs = config.sessionIdleDays * 24 * 60 * 60 * 1000;
    if (Date.now() - new Date(user.lastActiveAt).getTime() > idleLimitMs) {
      await dbStore.updateUser(user.id, { activeSessionId: null });
      return null;
    }
    if (Date.now() - new Date(user.lastActiveAt).getTime() > 15 * 60 * 1000) {
      await dbStore.updateUser(user.id, { lastActiveAt: new Date().toISOString() });
    }
    return {
      student: user,
      jti: payload.jti,
      expMs: payload.exp ? payload.exp * 1000 : undefined,
    };
  } catch {
    return null;
  }
}

export async function verifyAdminTokenString(token: string): Promise<{
  admin: AdminRecord;
  jti?: string;
  expMs?: number;
} | null> {
  try {
    const payload = jwt.verify(token, config.jwtSecret) as {
      sub: string;
      typ: string;
      jti?: string;
      exp?: number;
    };
    if (payload.typ !== 'admin') return null;
    if (payload.jti && (await extensionsStore.isTokenRevoked(payload.jti))) return null;
    const admin = await dbStore.findAdminById(payload.sub);
    if (!admin) return null;
    return {
      admin,
      jti: payload.jti,
      expMs: payload.exp ? payload.exp * 1000 : undefined,
    };
  } catch {
    return null;
  }
}

/**
 * CSRF protection for cookie-authenticated mutating routes:
 * Bearer-authenticated mobile requests bypass cookie CSRF, while cookie requests
 * must include a valid Origin matching Host/X-Forwarded-Host or X-Requested-With.
 */
export function verifyMutationOrigin(req: Request, res: Response, next: NextFunction) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  if (extractBearerToken(req)) return next();
  const origin = req.headers.origin;
  const xrw = req.headers['x-requested-with'];
  if (xrw === 'XMLHttpRequest' || xrw === 'SchoolPortal') return next();
  if (!origin) return next();
  try {
    const originHost = new URL(origin).host;
    const forwardedHost = String(req.headers['x-forwarded-host'] || req.headers.host || '');
    const clientUrlHost = new URL(config.clientUrl).host;
    if (originHost === forwardedHost || originHost === clientUrlHost) {
      return next();
    }
  } catch {
    // fall through
  }
  return res.status(403).json({ error: 'Invalid request origin' });
}

export async function optionalStudent(req: AuthedRequest, res: Response, next: NextFunction) {
  const bearer = extractBearerToken(req);
  const cookieToken = req.cookies?.[STUDENT_COOKIE_NAME];
  const token = bearer || cookieToken;
  if (!token) return next();

  const verified = await verifyStudentTokenString(token);
  if (verified) {
    req.student = verified.student;
    req.tokenJti = verified.jti;
    req.tokenExpMs = verified.expMs;
  } else if (!bearer && cookieToken) {
    clearHttpOnlyCookie(req, res, STUDENT_COOKIE_NAME);
  }
  return next();
}

export async function requireStudent(req: AuthedRequest, res: Response, next: NextFunction) {
  await optionalStudent(req, res, () => {
    if (!req.student) {
      return res.status(401).json({ error: 'Student registration is required.' });
    }
    return next();
  });
}

export async function optionalAdmin(req: AuthedRequest, res: Response, next: NextFunction) {
  const bearer = extractBearerToken(req);
  const cookieToken = req.cookies?.[ADMIN_COOKIE_NAME];
  const token = bearer || cookieToken;
  if (!token) return next();

  const verified = await verifyAdminTokenString(token);
  if (verified) {
    req.admin = verified.admin;
    req.tokenJti = verified.jti;
    req.tokenExpMs = verified.expMs;
  } else if (!bearer && cookieToken) {
    clearHttpOnlyCookie(req, res, ADMIN_COOKIE_NAME);
  }
  return next();
}

export async function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction) {
  const bearer = extractBearerToken(req);
  const cookieToken = req.cookies?.[ADMIN_COOKIE_NAME];
  const token = bearer || cookieToken;
  if (!token) return res.status(401).json({ error: 'Authentication required' });

  const verified = await verifyAdminTokenString(token);
  if (!verified) {
    if (!bearer && cookieToken) clearHttpOnlyCookie(req, res, ADMIN_COOKIE_NAME);
    return res.status(401).json({ error: 'Session expired' });
  }
  req.admin = verified.admin;
  req.tokenJti = verified.jti;
  req.tokenExpMs = verified.expMs;
  return next();
}

export function requireOwner(req: AuthedRequest, res: Response, next: NextFunction) {
  if (!req.admin || req.admin.role !== 'owner') {
    return res.status(403).json({ error: 'Owner permission required' });
  }
  return next();
}

export function requirePermission(perm: AdminPermission) {
  return (req: AuthedRequest, res: Response, next: NextFunction) => {
    if (!req.admin) return res.status(401).json({ error: 'Authentication required' });
    if (req.admin.role === 'owner' || req.admin.permissions[perm]) {
      return next();
    }
    return res.status(403).json({ error: `Missing permission: ${perm}` });
  };
}
