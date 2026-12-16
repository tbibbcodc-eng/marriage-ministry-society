import type { Context, MiddlewareHandler } from 'hono';
import { getCookie, setCookie, deleteCookie } from 'hono/cookie';
import type { Bindings, Couple, User, Variables, Viewer } from './types';
import { randomToken } from './util';

const SESSION_COOKIE = 'society_session';
const SESSION_DAYS = 30;
const LINK_MINUTES = 20;

type Ctx = Context<{ Bindings: Bindings; Variables: Variables }>;

export function isAdminEmail(env: Bindings, email: string): boolean {
  return (env.ADMIN_EMAILS || '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean)
    .includes(email.toLowerCase());
}

export async function createMagicLink(env: Bindings, email: string): Promise<string> {
  const token = randomToken(24);
  const expires = new Date(Date.now() + LINK_MINUTES * 60_000).toISOString();
  await env.DB.prepare('INSERT INTO magic_links (token, email, expires_at) VALUES (?, ?, ?)')
    .bind(token, email.toLowerCase(), expires)
    .run();
  return `${env.SITE_URL}/auth/${token}`;
}

/** Returns the user for a valid, unused link, or null. Marks the link used. */
export async function consumeMagicLink(env: Bindings, token: string): Promise<User | null> {
  const link = await env.DB.prepare('SELECT * FROM magic_links WHERE token = ?').bind(token).first<{
    token: string; email: string; expires_at: string; used_at: string | null;
  }>();
  if (!link || link.used_at || new Date(link.expires_at).getTime() < Date.now()) return null;
  await env.DB.prepare("UPDATE magic_links SET used_at = datetime('now') WHERE token = ?").bind(token).run();

  const user = await env.DB.prepare('SELECT * FROM users WHERE email = ?').bind(link.email).first<User>();
  if (!user) return null;
  if (isAdminEmail(env, user.email) && !user.is_admin) {
    await env.DB.prepare('UPDATE users SET is_admin = 1 WHERE id = ?').bind(user.id).run();
    user.is_admin = 1;
  }
  return user;
}

export async function startSession(c: Ctx, user: User): Promise<void> {
  const id = randomToken(32);
  const expires = new Date(Date.now() + SESSION_DAYS * 86_400_000);
  await c.env.DB.prepare('INSERT INTO sessions (id, user_id, expires_at) VALUES (?, ?, ?)')
    .bind(id, user.id, expires.toISOString())
    .run();
  setCookie(c, SESSION_COOKIE, id, {
    httpOnly: true,
    secure: !c.env.SITE_URL.startsWith('http://localhost'),
    sameSite: 'Lax',
    path: '/',
    expires,
  });
}

export async function endSession(c: Ctx): Promise<void> {
  const id = getCookie(c, SESSION_COOKIE);
  if (id) await c.env.DB.prepare('DELETE FROM sessions WHERE id = ?').bind(id).run();
  deleteCookie(c, SESSION_COOKIE, { path: '/' });
}

export async function loadViewer(env: Bindings, sessionId: string | undefined): Promise<Viewer | null> {
  if (!sessionId) return null;
  const user = await env.DB.prepare(
    `SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id
     WHERE s.id = ? AND s.expires_at > datetime('now')`,
  ).bind(sessionId).first<User>();
  if (!user) return null;

  let couple: Couple | null = null;
  let spouse: User | null = null;
  if (user.couple_id) {
    couple = await env.DB.prepare('SELECT * FROM couples WHERE id = ?').bind(user.couple_id).first<Couple>();
    spouse = await env.DB.prepare('SELECT * FROM users WHERE couple_id = ? AND id != ? LIMIT 1')
      .bind(user.couple_id, user.id)
      .first<User>();
  }
  return { user, couple, spouse, isAdmin: user.is_admin === 1 || isAdminEmail(env, user.email) };
}

/** Attaches the viewer (or null) to every request. */
export const sessionMiddleware: MiddlewareHandler<{ Bindings: Bindings; Variables: Variables }> = async (c, next) => {
  const viewer = await loadViewer(c.env, getCookie(c, SESSION_COOKIE));
  c.set('viewer', viewer);
  if (viewer) {
    c.executionCtx.waitUntil(
      c.env.DB.prepare("UPDATE users SET last_seen_at = datetime('now') WHERE id = ?").bind(viewer.user.id).run(),
    );
  }
  await next();
};

export const requireUser: MiddlewareHandler<{ Bindings: Bindings; Variables: Variables }> = async (c, next) => {
  if (!c.get('viewer')) return c.redirect('/login?next=' + encodeURIComponent(c.req.path));
  await next();
};

export const requireAdmin: MiddlewareHandler<{ Bindings: Bindings; Variables: Variables }> = async (c, next) => {
  const v = c.get('viewer');
  if (!v) return c.redirect('/login?next=' + encodeURIComponent(c.req.path));
  if (!v.isAdmin) return c.text('Admins only', 403);
  await next();
};
