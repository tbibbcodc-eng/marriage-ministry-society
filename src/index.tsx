import { Hono } from 'hono';
import { html } from 'hono/html';
import type { Bindings, Comment, Couple, Event, Level, Post, Replay, Resource, Space, User, Variables, Viewer } from './types';
import { ROLES } from './types';
import {
  consumeMagicLink, createMagicLink, endSession, isAdminEmail, requireAdmin, requireUser, sessionMiddleware, startSession,
} from './auth';
import { magicLinkEmail, sendEmail, wrapEmail } from './email';
import { currentLevel, trackState } from './drip';
import { createMeetingToken, createRoom, dailyEnabled, recordingAccessLink, transcriptAccessLink, verifyWebhook } from './daily';
import { bunnyEmbedUrl, bunnyEnabled, bunnyFetchFromUrl } from './bunny';
import { summarizeTranscript } from './ai';
import { fmtBytes, fmtDate, randomToken, rolesInclude, slugify, todayIso } from './util';
import { mountStatic } from './static';
import { Layout } from './views/layout';
import { JoinForm, Landing, LinkSent, LoginForm, Message } from './views/public';
import { EventPage, Home, LevelPage, MePage, PostPage, SessionsPage, SpacePage, TrackPage, VaultPage } from './views/member';
import { AdminCouples, AdminEvents, AdminLevels, AdminOverview, AdminReplays, AdminSpaces, AdminVault, JethroReport } from './views/admin';

type App = { Bindings: Bindings; Variables: Variables };
const app = new Hono<App>();
mountStatic(app);
app.use('*', sessionMiddleware);

// ---------- helpers ----------

function roleOf(v: Viewer | null): string {
  return v?.couple?.role ?? 'member';
}

async function visibleSpaces(env: Bindings, role: string): Promise<Space[]> {
  const { results } = await env.DB.prepare('SELECT * FROM spaces ORDER BY position, id').all<Space>();
  return results.filter((s) => rolesInclude(s.visible_roles, role));
}

async function page(c: any, opts: { title?: string; current?: string; wide?: boolean }, node: any) {
  const viewer: Viewer | null = c.get('viewer');
  const spaces = viewer ? await visibleSpaces(c.env, roleOf(viewer)) : [];
  const flash = c.req.query('m') || null;
  return c.html(
    html`<!doctype html>${(
      <Layout siteName={c.env.SITE_NAME} title={opts.title} current={opts.current} viewer={viewer} spaces={spaces} flash={flash} wide={opts.wide}>
        {node}
      </Layout>
    )}`,
  );
}

function rolesFromForm(body: Record<string, any>): string {
  const raw = body['roles'];
  const list = Array.isArray(raw) ? raw : raw ? [raw] : [];
  const clean = list.filter((r: string) => (ROLES as string[]).includes(r));
  return (clean.length ? clean : ['founding']).join(',');
}

function str(v: unknown): string {
  return typeof v === 'string' ? v.trim() : '';
}

async function spaceBySlug(env: Bindings, slug: string) {
  return env.DB.prepare('SELECT * FROM spaces WHERE slug = ?').bind(slug).first<Space>();
}

async function levelsAll(env: Bindings): Promise<Level[]> {
  return (await env.DB.prepare('SELECT * FROM levels ORDER BY number').all<Level>()).results;
}

async function coupleCompletions(env: Bindings, coupleId: number) {
  return (
    await env.DB.prepare(
      `SELECT sc.level_number, sc.user_id FROM step_completions sc JOIN users u ON u.id = sc.user_id WHERE u.couple_id = ?`,
    ).bind(coupleId).all<{ level_number: number; user_id: number }>()
  ).results;
}

async function trackFor(env: Bindings, v: Viewer) {
  if (!v.couple) return [];
  const [levels, completions] = await Promise.all([levelsAll(env), coupleCompletions(env, v.couple.id)]);
  return trackState(levels, v.couple, v.user, v.spouse, completions);
}

const POST_SELECT = `SELECT p.*, u.name AS author_name,
  (SELECT COUNT(*) FROM comments c WHERE c.post_id = p.id) AS comment_count
  FROM posts p LEFT JOIN users u ON u.id = p.user_id`;

// ---------- public ----------

app.get('/', (c) => {
  if (c.get('viewer')) return c.redirect('/home');
  return page(c, {}, <Landing />);
});

app.get('/join', (c) => page(c, { title: 'Join the Society' }, <JoinForm />));

app.post('/join', async (c) => {
  const b = await c.req.parseBody();
  const values = Object.fromEntries(Object.entries(b).map(([k, v]) => [k, str(v)]));
  const { couple_name, church, name_a, email_a, name_b, email_b } = values;
  const fail = (error: string) => page(c, { title: 'Join the Society' }, <JoinForm error={error} values={values} />);
  if (!couple_name || !name_a || !email_a || !name_b || !email_b) return fail('Please fill in every field.');
  if (email_a.toLowerCase() === email_b.toLowerCase()) return fail('You and your spouse need different email addresses.');
  const taken = await c.env.DB.prepare('SELECT email FROM users WHERE email IN (?, ?)').bind(email_a, email_b).first();
  if (taken) return fail('One of those emails already has an account. Sign in instead.');

  const couple = await c.env.DB.prepare('INSERT INTO couples (name, join_date, role, church) VALUES (?, ?, ?, ?) RETURNING id')
    .bind(couple_name, todayIso(), 'member', church || null).first<{ id: number }>();
  const admin = (e: string) => (isAdminEmail(c.env, e) ? 1 : 0);
  await c.env.DB.batch([
    c.env.DB.prepare('INSERT INTO users (email, name, couple_id, is_admin) VALUES (?, ?, ?, ?)').bind(email_a, name_a, couple!.id, admin(email_a)),
    c.env.DB.prepare('INSERT INTO users (email, name, couple_id, is_admin) VALUES (?, ?, ?, ?)').bind(email_b, name_b, couple!.id, admin(email_b)),
  ]);

  const linkA = await createMagicLink(c.env, email_a);
  const linkB = await createMagicLink(c.env, email_b);
  const sentA = await sendEmail(c.env, email_a, 'Welcome to the Society', magicLinkEmail(c.env, linkA));
  await sendEmail(c.env, email_b, `${name_a} added you to the Society`, wrapEmail(c.env, `${name_a} signed you both up`,
    `<p>${name_a} joined the Marriage & Ministry Society as "${couple_name}" and added you as their spouse.</p>
     <p style="margin:24px 0"><a href="${linkB}" style="display:inline-block;background:#8CA3B0;color:#1A1A1A;text-decoration:none;padding:12px 24px;border-radius:999px;font-weight:bold">Sign in to the Society</a></p>
     <p style="font-size:13px;color:#6B7280">The Track only moves when you both finish each together step, so your sign-in matters.</p>`));
  const dev = c.env.DEV_MODE === 'true' && !sentA.sent ? linkA : null;
  return page(c, { title: 'Check your email' }, <LinkSent email={email_a} devLink={dev} failed={!sentA.sent && !dev} />);
});

app.get('/login', (c) => page(c, { title: 'Sign in' }, <LoginForm next={c.req.query('next')} />));

app.post('/login', async (c) => {
  const b = await c.req.parseBody();
  const email = str(b['email']);
  const user = await c.env.DB.prepare('SELECT * FROM users WHERE email = ?').bind(email).first<User>();
  // Same answer whether or not the email exists, so the form cannot be used to probe for members.
  let dev: string | null = null;
  let failed = false;
  if (user) {
    const link = await createMagicLink(c.env, email);
    const r = await sendEmail(c.env, email, 'Your sign-in link', magicLinkEmail(c.env, link));
    if (c.env.DEV_MODE === 'true' && !r.sent) dev = link;
    else if (!r.sent) failed = true;
  }
  return page(c, { title: 'Check your email' }, <LinkSent email={email} devLink={dev} failed={failed} />);
});

app.get('/auth/:token', async (c) => {
  const user = await consumeMagicLink(c.env, c.req.param('token'));
  if (!user) return page(c, { title: 'Link expired' }, <Message title="That link is no good">
    <p>It was already used or it expired. <a href="/login">Ask for a new one.</a></p></Message>);
  await startSession(c, user);
  return c.redirect('/home');
});

app.post('/logout', async (c) => {
  await endSession(c);
  return c.redirect('/');
});

// ---------- member ----------

app.use('/home', requireUser);
app.get('/home', async (c) => {
  const v = c.get('viewer')!;
  const role = roleOf(v);
  const states = await trackFor(c.env, v);
  const cur = currentLevel(states);
  const next = cur ? states.find((s) => s.level.number === cur.level.number + 1) ?? null : states[0] ?? null;
  const spaces = await visibleSpaces(c.env, role);
  const ids = spaces.map((s) => s.id);
  const recent = ids.length
    ? (await c.env.DB.prepare(`${POST_SELECT} WHERE p.is_draft = 0 AND p.space_id IN (${ids.map(() => '?').join(',')}) ORDER BY p.created_at DESC LIMIT 8`).bind(...ids).all<Post>()).results
    : [];
  const nextEvent = await c.env.DB.prepare(`SELECT * FROM events WHERE starts_at > datetime('now', '-2 hours') ORDER BY starts_at LIMIT 1`).first<Event>();
  const checks = (await c.env.DB.prepare(`SELECT day FROM checkins WHERE user_id = ? AND day >= date('now', '-30 days') ORDER BY day DESC`).bind(v.user.id).all<{ day: string }>()).results;
  const today = todayIso();
  const checkedInToday = checks.some((r) => r.day === today);
  let streak = 0;
  const d = new Date(today + 'T00:00:00Z');
  if (!checkedInToday) d.setUTCDate(d.getUTCDate() - 1);
  for (;;) {
    const day = d.toISOString().slice(0, 10);
    if (!checks.some((r) => r.day === day)) break;
    streak++;
    d.setUTCDate(d.getUTCDate() - 1);
  }
  return page(c, { title: 'Home', current: 'home' }, (
    <Home viewer={v} current={cur} next={next} nextEvent={nextEvent && rolesInclude(nextEvent.visible_roles, role) ? nextEvent : null}
      recent={recent} spaces={spaces} checkedInToday={checkedInToday} streak={streak} round={checks.length} />
  ));
});

app.post('/checkin', requireUser, async (c) => {
  const v = c.get('viewer')!;
  await c.env.DB.prepare('INSERT OR IGNORE INTO checkins (user_id, day) VALUES (?, ?)').bind(v.user.id, todayIso()).run();
  return c.redirect('/home?m=Checked+in.+Keep+going.');
});

app.get('/me', requireUser, (c) => page(c, { title: 'Your account' }, <MePage viewer={c.get('viewer')!} />));
app.post('/me', requireUser, async (c) => {
  const b = await c.req.parseBody();
  const name = str(b['name']);
  if (name) await c.env.DB.prepare('UPDATE users SET name = ? WHERE id = ?').bind(name, c.get('viewer')!.user.id).run();
  return c.redirect('/me?m=Saved');
});

// spaces and posts
app.get('/s/:slug', requireUser, async (c) => {
  const v = c.get('viewer')!;
  const space = await spaceBySlug(c.env, c.req.param('slug'));
  if (!space || !rolesInclude(space.visible_roles, roleOf(v))) return c.notFound();
  if (space.kind !== 'feed') return c.redirect(space.kind === 'track' ? '/track' : `/${space.kind}`);
  const posts = (await c.env.DB.prepare(`${POST_SELECT} WHERE p.space_id = ? AND (p.is_draft = 0 OR ?) ORDER BY p.pinned DESC, p.created_at DESC LIMIT 100`)
    .bind(space.id, v.isAdmin ? 1 : 0).all<Post>()).results;
  return page(c, { title: space.name, current: `s:${space.slug}` }, <SpacePage space={space} posts={posts} viewer={v} />);
});

app.post('/s/:slug/posts', requireUser, async (c) => {
  const v = c.get('viewer')!;
  const space = await spaceBySlug(c.env, c.req.param('slug'));
  if (!space || !rolesInclude(space.visible_roles, roleOf(v))) return c.notFound();
  const b = await c.req.parseBody();
  const title = str(b['title']);
  const body = str(b['body']);
  if (!title) return c.redirect(`/s/${space.slug}?m=A+title+is+needed`);
  const r = await c.env.DB.prepare('INSERT INTO posts (space_id, user_id, title, body) VALUES (?, ?, ?, ?) RETURNING id')
    .bind(space.id, v.user.id, title, body).first<{ id: number }>();
  return c.redirect(`/p/${r!.id}`);
});

app.get('/p/:id', requireUser, async (c) => {
  const v = c.get('viewer')!;
  const post = await c.env.DB.prepare(`${POST_SELECT} WHERE p.id = ?`).bind(c.req.param('id')).first<Post>();
  if (!post) return c.notFound();
  const space = await c.env.DB.prepare('SELECT * FROM spaces WHERE id = ?').bind(post.space_id).first<Space>();
  if (!space || !rolesInclude(space.visible_roles, roleOf(v))) return c.notFound();
  if (post.is_draft && !v.isAdmin) return c.notFound();
  const comments = (await c.env.DB.prepare('SELECT c.*, u.name AS author_name FROM comments c LEFT JOIN users u ON u.id = c.user_id WHERE c.post_id = ? ORDER BY c.created_at').bind(post.id).all<Comment>()).results;
  const embedUrl = post.bunny_video_id && c.env.BUNNY_LIBRARY_ID ? bunnyEmbedUrl(c.env, post.bunny_video_id) : null;
  return page(c, { title: post.title, current: `s:${space.slug}` }, <PostPage post={post} space={space} comments={comments} viewer={v} embedUrl={embedUrl} />);
});

app.post('/p/:id/comments', requireUser, async (c) => {
  const v = c.get('viewer')!;
  const id = Number(c.req.param('id'));
  const b = await c.req.parseBody();
  const body = str(b['body']);
  const parent = Number(str(b['parent_id'])) || null;
  if (body) await c.env.DB.prepare('INSERT INTO comments (post_id, user_id, parent_id, body) VALUES (?, ?, ?, ?)').bind(id, v.user.id, parent, body).run();
  return c.redirect(`/p/${id}#comments`);
});

app.post('/p/:id/pin', requireAdmin, async (c) => {
  const id = c.req.param('id');
  await c.env.DB.prepare('UPDATE posts SET pinned = CASE pinned WHEN 1 THEN 0 ELSE 1 END WHERE id = ?').bind(id).run();
  return c.redirect(`/p/${id}`);
});
app.post('/p/:id/publish', requireAdmin, async (c) => {
  const id = c.req.param('id');
  await c.env.DB.prepare("UPDATE posts SET is_draft = 0, created_at = datetime('now') WHERE id = ?").bind(id).run();
  return c.redirect(`/p/${id}?m=Published`);
});
app.post('/p/:id/delete', requireAdmin, async (c) => {
  const post = await c.env.DB.prepare('SELECT p.id, s.slug FROM posts p JOIN spaces s ON s.id = p.space_id WHERE p.id = ?').bind(c.req.param('id')).first<{ id: number; slug: string }>();
  if (post) await c.env.DB.prepare('DELETE FROM posts WHERE id = ?').bind(post.id).run();
  return c.redirect(post ? `/s/${post.slug}?m=Deleted` : '/home');
});

// The Track
app.get('/track', requireUser, async (c) => {
  const v = c.get('viewer')!;
  return page(c, { title: 'The Track', current: 'track' }, <TrackPage viewer={v} states={await trackFor(c.env, v)} />);
});

app.get('/track/:n', requireUser, async (c) => {
  const v = c.get('viewer')!;
  const states = await trackFor(c.env, v);
  const s = states.find((x) => x.level.number === Number(c.req.param('n')));
  if (!s) return c.notFound();
  const embedUrl = s.level.bunny_video_id && c.env.BUNNY_LIBRARY_ID ? bunnyEmbedUrl(c.env, s.level.bunny_video_id) : null;
  return page(c, { title: `Level ${s.level.number}: ${s.level.name}`, current: 'track' }, <LevelPage viewer={v} state={s} embedUrl={embedUrl} />);
});

app.post('/track/:n/done', requireUser, async (c) => {
  const v = c.get('viewer')!;
  const n = Number(c.req.param('n'));
  const states = await trackFor(c.env, v);
  const s = states.find((x) => x.level.number === n);
  if (!s || s.status.startsWith('locked')) return c.redirect(`/track/${n}?m=That+level+is+not+open+yet`);
  await c.env.DB.prepare('INSERT OR IGNORE INTO step_completions (level_number, user_id) VALUES (?, ?)').bind(n, v.user.id).run();
  if (v.spouse && !s.spouseDone) {
    const link = `${c.env.SITE_URL}/track/${n}`;
    c.executionCtx.waitUntil(sendEmail(c.env, v.spouse.email, `${v.user.name.split(' ')[0]} finished level ${n}`,
      wrapEmail(c.env, `${v.user.name.split(' ')[0]} is waiting on you`,
        `<p>${v.user.name} marked the together step for level ${n}, ${s.level.name}, as done. The next level opens once you mark it too.</p>
         <p><a href="${link}">Open level ${n}</a></p>`)));
  }
  return c.redirect(`/track/${n}?m=Marked.+${v.spouse ? (s.spouseDone ? 'You+are+both+done.' : 'Now+it+is+on+' + encodeURIComponent(v.spouse.name.split(' ')[0]) + '.') : ''}`);
});

app.post('/track/:n/undo', requireUser, async (c) => {
  const v = c.get('viewer')!;
  const n = Number(c.req.param('n'));
  await c.env.DB.prepare('DELETE FROM step_completions WHERE level_number = ? AND user_id = ?').bind(n, v.user.id).run();
  return c.redirect(`/track/${n}`);
});

// Society Sessions
app.get('/sessions', requireUser, async (c) => {
  const v = c.get('viewer')!;
  const role = roleOf(v);
  const all = (await c.env.DB.prepare('SELECT * FROM events ORDER BY starts_at').all<Event>()).results.filter((e) => rolesInclude(e.visible_roles, role));
  const cutoff = Date.now() - 2 * 3600_000;
  const upcoming = all.filter((e) => new Date(e.starts_at).getTime() >= cutoff);
  const past = all.filter((e) => new Date(e.starts_at).getTime() < cutoff).reverse();
  const sessionsSpace = await spaceBySlug(c.env, 'sessions');
  const replays = sessionsSpace
    ? (await c.env.DB.prepare(`${POST_SELECT} WHERE p.space_id = ? AND (p.is_draft = 0 OR ?) ORDER BY p.created_at DESC LIMIT 30`).bind(sessionsSpace.id, v.isAdmin ? 1 : 0).all<Post>()).results
    : [];
  return page(c, { title: 'Society Sessions', current: 'sessions' }, <SessionsPage upcoming={upcoming} past={past} replays={replays} isAdmin={v.isAdmin} />);
});

app.get('/sessions/:id', requireUser, async (c) => {
  const v = c.get('viewer')!;
  const ev = await c.env.DB.prepare('SELECT * FROM events WHERE id = ?').bind(c.req.param('id')).first<Event>();
  if (!ev || !rolesInclude(ev.visible_roles, roleOf(v))) return c.notFound();
  const start = new Date(ev.starts_at).getTime();
  const isLiveWindow = Date.now() >= start - 30 * 60_000 && Date.now() <= start + (ev.duration_min + 120) * 60_000;
  let roomUrl: string | null = null;
  if (ev.daily_room_url && ev.daily_room_name && isLiveWindow && dailyEnabled(c.env)) {
    try {
      const token = await createMeetingToken(c.env, ev.daily_room_name, v.user.name, v.isAdmin);
      roomUrl = `${ev.daily_room_url}?t=${token}`;
    } catch (e) {
      console.error(e);
    }
  }
  return page(c, { title: ev.title, current: 'sessions', wide: true }, <EventPage event={ev} viewer={v} roomUrl={roomUrl} dailyConfigured={dailyEnabled(c.env)} isLiveWindow={isLiveWindow} />);
});

// The Vault
app.get('/vault', requireUser, async (c) => {
  const role = roleOf(c.get('viewer'));
  const rows = (await c.env.DB.prepare('SELECT * FROM resources ORDER BY created_at DESC').all<Resource>()).results.filter((r) => rolesInclude(r.visible_roles, role));
  return page(c, { title: 'The Vault', current: 'vault' }, <VaultPage resources={rows} fmtBytes={fmtBytes} />);
});

app.get('/vault/:id/download', requireUser, async (c) => {
  const role = roleOf(c.get('viewer'));
  const r = await c.env.DB.prepare('SELECT * FROM resources WHERE id = ?').bind(c.req.param('id')).first<Resource>();
  if (!r || !rolesInclude(r.visible_roles, role)) return c.notFound();
  if (!c.env.VAULT) return c.text('File storage is not enabled yet', 503);
  const obj = await c.env.VAULT.get(r.r2_key);
  if (!obj) return c.text('File missing from storage', 404);
  return new Response(obj.body, {
    headers: {
      'Content-Type': r.content_type || 'application/octet-stream',
      'Content-Disposition': `attachment; filename="${r.filename.replace(/"/g, '')}"`,
      'Cache-Control': 'private, max-age=0',
    },
  });
});

// ---------- admin ----------

app.use('/admin/*', requireAdmin);
app.use('/admin', requireAdmin);

app.get('/admin', async (c) => {
  const one = async (sql: string) => (await c.env.DB.prepare(sql).first<{ n: number }>())!.n;
  const launched = (await c.env.DB.prepare("SELECT value FROM settings WHERE key = 'launched'").first<{ value: string }>())?.value === '1';
  return page(c, { title: 'Admin', current: 'admin' }, (
    <AdminOverview couples={await one('SELECT COUNT(*) n FROM couples')} users={await one('SELECT COUNT(*) n FROM users')}
      posts={await one('SELECT COUNT(*) n FROM posts')} pendingReplays={await one("SELECT COUNT(*) n FROM replays WHERE status IN ('new','failed')")}
      launched={launched} keys={integrationKeys(c.env)} />
  ));
});

function integrationKeys(env: Bindings): Record<string, boolean> {
  return {
    'R2 file storage (the Vault)': Boolean(env.VAULT),
    'Email (Cloudflare Email Sending or Resend)': Boolean(env.EMAIL || env.RESEND_API_KEY),
    'Daily (live rooms)': dailyEnabled(env),
    'Bunny Stream (video)': bunnyEnabled(env),
    'Anthropic (replay summaries)': Boolean(env.ANTHROPIC_API_KEY),
  };
}

app.post('/admin/test-email', async (c) => {
  const v = c.get('viewer')!;
  const r = await sendEmail(c.env, v.user.email, 'Test from the Society', wrapEmail(c.env, 'Email works', `<p>This is a test sent to ${v.user.email} from the admin panel.</p>`));
  const msg = r.sent ? `Test email sent to ${v.user.email}` : `Email failed: ${r.reason}`;
  return c.redirect('/admin?m=' + encodeURIComponent(msg));
});

app.post('/admin/launch', async (c) => {
  await c.env.DB.prepare("UPDATE settings SET value = CASE value WHEN '1' THEN '0' ELSE '1' END WHERE key = 'launched'").run();
  return c.redirect('/admin?m=Saved');
});

app.get('/admin/couples', async (c) => {
  const couples = (await c.env.DB.prepare(
    `SELECT c.*, COUNT(u.id) AS member_count, COALESCE(GROUP_CONCAT(u.name || ' <' || u.email || '>', ', '), '') AS members
     FROM couples c LEFT JOIN users u ON u.couple_id = c.id GROUP BY c.id ORDER BY c.created_at DESC`,
  ).all<Couple & { members: string; member_count: number }>()).results;
  const unattached = (await c.env.DB.prepare('SELECT * FROM users WHERE couple_id IS NULL ORDER BY name').all<User>()).results;
  return page(c, { title: 'Couples', current: 'admin' }, <AdminCouples couples={couples} unattached={unattached} />);
});

app.post('/admin/couples', async (c) => {
  const b = await c.req.parseBody();
  const name = str(b['name']), join = str(b['join_date']) || todayIso(), role = str(b['role']) || 'member';
  const couple = await c.env.DB.prepare('INSERT INTO couples (name, join_date, role) VALUES (?, ?, ?) RETURNING id').bind(name, join, role).first<{ id: number }>();
  for (const [n, e] of [[str(b['name_a']), str(b['email_a'])], [str(b['name_b']), str(b['email_b'])]]) {
    if (!e) continue;
    await c.env.DB.prepare('INSERT INTO users (email, name, couple_id) VALUES (?, ?, ?) ON CONFLICT(email) DO UPDATE SET couple_id = excluded.couple_id')
      .bind(e, n || e, couple!.id).run();
    const link = await createMagicLink(c.env, e);
    await sendEmail(c.env, e, 'Welcome to the Society', magicLinkEmail(c.env, link));
  }
  return c.redirect('/admin/couples?m=Couple+added+and+sign-in+links+sent');
});

app.post('/admin/couples/:id', async (c) => {
  const b = await c.req.parseBody();
  const role = (ROLES as string[]).includes(str(b['role'])) ? str(b['role']) : 'member';
  await c.env.DB.prepare('UPDATE couples SET join_date = ?, role = ? WHERE id = ?').bind(str(b['join_date']) || todayIso(), role, c.req.param('id')).run();
  return c.redirect('/admin/couples?m=Saved');
});

app.post('/admin/couples/:id/attach', async (c) => {
  const b = await c.req.parseBody();
  await c.env.DB.prepare('UPDATE users SET couple_id = ? WHERE id = ?').bind(c.req.param('id'), Number(str(b['user_id']))).run();
  return c.redirect('/admin/couples?m=Attached');
});

app.get('/admin/spaces', async (c) => {
  const spaces = (await c.env.DB.prepare('SELECT * FROM spaces ORDER BY position, id').all<Space>()).results;
  return page(c, { title: 'Spaces', current: 'admin' }, <AdminSpaces spaces={spaces} />);
});

app.post('/admin/spaces', async (c) => {
  const b = await c.req.parseBody({ all: true });
  const name = str(b['name']);
  if (!name) return c.redirect('/admin/spaces?m=Name+needed');
  let slug = slugify(name);
  if (await spaceBySlug(c.env, slug)) slug = `${slug}-${randomToken(2)}`;
  const max = (await c.env.DB.prepare('SELECT COALESCE(MAX(position),0) n FROM spaces').first<{ n: number }>())!.n;
  await c.env.DB.prepare('INSERT INTO spaces (slug, name, description, kind, visible_roles, position) VALUES (?, ?, ?, ?, ?, ?)')
    .bind(slug, name, str(b['description']) || null, 'feed', rolesFromForm(b), max + 1).run();
  return c.redirect('/admin/spaces?m=Space+created');
});

app.post('/admin/spaces/:id', async (c) => {
  const b = await c.req.parseBody({ all: true });
  await c.env.DB.prepare('UPDATE spaces SET visible_roles = ?, position = ? WHERE id = ?').bind(rolesFromForm(b), Number(str(b['position'])) || 0, c.req.param('id')).run();
  return c.redirect('/admin/spaces?m=Saved');
});

app.post('/admin/spaces/:id/delete', async (c) => {
  await c.env.DB.prepare("DELETE FROM spaces WHERE id = ? AND kind = 'feed'").bind(c.req.param('id')).run();
  return c.redirect('/admin/spaces?m=Deleted');
});

app.get('/admin/levels', async (c) => page(c, { title: 'The Track', current: 'admin' }, <AdminLevels levels={await levelsAll(c.env)} />));

app.post('/admin/levels/:n', async (c) => {
  const b = await c.req.parseBody();
  await c.env.DB.prepare('UPDATE levels SET name = ?, summary = ?, body = ?, together_step = ?, bunny_video_id = ? WHERE number = ?')
    .bind(str(b['name']) || `Level ${c.req.param('n')}`, str(b['summary']), str(b['body']), str(b['together_step']), str(b['bunny_video_id']) || null, Number(c.req.param('n'))).run();
  return c.redirect('/admin/levels?m=Saved');
});

app.get('/admin/events', async (c) => {
  const events = (await c.env.DB.prepare('SELECT * FROM events ORDER BY starts_at DESC').all<Event>()).results;
  return page(c, { title: 'Sessions', current: 'admin' }, <AdminEvents events={events} dailyConfigured={dailyEnabled(c.env)} />);
});

app.post('/admin/events', async (c) => {
  const v = c.get('viewer')!;
  const b = await c.req.parseBody({ all: true });
  const title = str(b['title']);
  const startsRaw = str(b['starts_at']);
  if (!title || !startsRaw) return c.redirect('/admin/events?m=Title+and+start+time+needed');
  const startsAt = new Date(startsRaw.length === 16 ? startsRaw + ':00Z' : startsRaw).toISOString();
  const duration = Number(str(b['duration_min'])) || 60;
  const ev = await c.env.DB.prepare('INSERT INTO events (title, description, starts_at, duration_min, visible_roles, created_by) VALUES (?, ?, ?, ?, ?, ?) RETURNING id')
    .bind(title, str(b['description']) || null, startsAt, duration, rolesFromForm(b), v.user.id).first<{ id: number }>();
  let msg = 'Session scheduled';
  if (dailyEnabled(c.env)) {
    try {
      const room = await createRoom(c.env, `society-${ev!.id}-${randomToken(3)}`, startsAt, duration);
      if (room) await c.env.DB.prepare('UPDATE events SET daily_room_name = ?, daily_room_url = ? WHERE id = ?').bind(room.name, room.url, ev!.id).run();
      msg += ' with a live room';
    } catch (e) {
      msg += ', but the Daily room failed: ' + String(e).slice(0, 120);
    }
  }
  return c.redirect('/admin/events?m=' + encodeURIComponent(msg));
});

app.post('/admin/events/:id/room', async (c) => {
  const ev = await c.env.DB.prepare('SELECT * FROM events WHERE id = ?').bind(c.req.param('id')).first<Event>();
  if (!ev) return c.notFound();
  try {
    const room = await createRoom(c.env, `society-${ev.id}-${randomToken(3)}`, ev.starts_at, ev.duration_min);
    if (room) await c.env.DB.prepare('UPDATE events SET daily_room_name = ?, daily_room_url = ? WHERE id = ?').bind(room.name, room.url, ev.id).run();
    return c.redirect('/admin/events?m=Room+created');
  } catch (e) {
    return c.redirect('/admin/events?m=' + encodeURIComponent('Daily failed: ' + String(e).slice(0, 160)));
  }
});

app.post('/admin/events/:id/delete', async (c) => {
  await c.env.DB.prepare('DELETE FROM events WHERE id = ?').bind(c.req.param('id')).run();
  return c.redirect('/admin/events?m=Deleted');
});

app.get('/admin/vault', async (c) => {
  const resources = (await c.env.DB.prepare('SELECT * FROM resources ORDER BY created_at DESC').all<Resource>()).results;
  return page(c, { title: 'The Vault', current: 'admin' }, <AdminVault resources={resources} />);
});

app.post('/admin/vault', async (c) => {
  const v = c.get('viewer')!;
  const b = await c.req.parseBody({ all: true });
  const file = b['file'];
  if (!c.env.VAULT) return c.redirect('/admin/vault?m=' + encodeURIComponent('File storage is off: enable R2 in Cloudflare, create the society-vault bucket, uncomment the binding in wrangler.jsonc and redeploy.'));
  if (!(file instanceof File) || !file.size) return c.redirect('/admin/vault?m=Choose+a+file');
  const key = `vault/${Date.now()}-${randomToken(4)}-${file.name.replace(/[^\w.\-]+/g, '_')}`;
  await c.env.VAULT.put(key, file.stream(), { httpMetadata: { contentType: file.type || 'application/octet-stream' } });
  await c.env.DB.prepare('INSERT INTO resources (title, description, r2_key, filename, content_type, size, visible_roles, uploaded_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
    .bind(str(b['title']) || file.name, str(b['description']) || null, key, file.name, file.type || null, file.size, rolesFromForm(b), v.user.id).run();
  return c.redirect('/admin/vault?m=Uploaded');
});

app.post('/admin/vault/:id/delete', async (c) => {
  const r = await c.env.DB.prepare('SELECT * FROM resources WHERE id = ?').bind(c.req.param('id')).first<Resource>();
  if (r) {
    if (c.env.VAULT) await c.env.VAULT.delete(r.r2_key);
    await c.env.DB.prepare('DELETE FROM resources WHERE id = ?').bind(r.id).run();
  }
  return c.redirect('/admin/vault?m=Deleted');
});

app.get('/admin/replays', async (c) => {
  const replays = (await c.env.DB.prepare('SELECT r.*, e.title AS event_title FROM replays r LEFT JOIN events e ON e.id = r.event_id ORDER BY r.created_at DESC').all<Replay & { event_title: string | null }>()).results;
  return page(c, { title: 'Replays', current: 'admin' }, <AdminReplays replays={replays} keys={integrationKeys(c.env)} />);
});

app.post('/admin/replays/:id/retry', async (c) => {
  await processReplay(c.env, Number(c.req.param('id')));
  return c.redirect('/admin/replays');
});

async function jethroData(env: Bindings) {
  const q = async <T,>(sql: string) => (await env.DB.prepare(sql).all<T>()).results;
  const one = async (sql: string) => (await env.DB.prepare(sql).first<{ n: number }>())?.n ?? 0;
  const couples = (await q<Couple>('SELECT * FROM couples'));
  const users = await q<User>('SELECT * FROM users WHERE couple_id IS NOT NULL');
  const levels = await levelsAll(env);
  const completions = await q<{ level_number: number; user_id: number }>('SELECT level_number, user_id FROM step_completions');

  const byLevelMap = new Map<number, number>();
  let opened = 0, finished = 0, waiting = 0;
  for (const cp of couples) {
    const members = users.filter((u) => u.couple_id === cp.id);
    const me = members[0];
    if (!me) { byLevelMap.set(1, (byLevelMap.get(1) || 0) + 1); continue; }
    const states = trackState(levels, cp, me, members[1] || null, completions);
    const cur = currentLevel(states);
    const lvl = cur?.level.number ?? 1;
    byLevelMap.set(lvl, (byLevelMap.get(lvl) || 0) + 1);
    for (const s of states) {
      if (s.status === 'open' || s.status === 'done') { opened++; if (s.status === 'done') finished++; }
      if (s.status === 'locked_spouse') waiting++;
    }
  }
  const byLevel = levels.map((l) => ({ level: l.number, n: byLevelMap.get(l.number) || 0 }));
  const byRole = await q<{ role: string; n: number }>('SELECT role, COUNT(*) n FROM couples GROUP BY role');
  const activeLast30 = await one("SELECT COUNT(*) n FROM users WHERE last_seen_at >= datetime('now', '-30 days')");
  const checkins = await one("SELECT COUNT(*) n FROM checkins WHERE day >= date('now', '-30 days')");
  const checkinRate = users.length ? Math.round((checkins / (users.length * 30)) * 100) : 0;
  const postsLast90 = (await one("SELECT COUNT(*) n FROM posts WHERE created_at >= datetime('now', '-90 days')")) + (await one("SELECT COUNT(*) n FROM comments WHERE created_at >= datetime('now', '-90 days')"));
  const churches = await one("SELECT COUNT(DISTINCT LOWER(TRIM(church))) n FROM couples WHERE church IS NOT NULL AND church != ''");
  const now = new Date();
  const quarter = `Q${Math.floor(now.getUTCMonth() / 3) + 1} ${now.getUTCFullYear()}`;
  return {
    quarter, couples: couples.length, byRole, byLevel, completionRate: opened ? Math.round((finished / opened) * 100) : 0,
    waitingOnSpouse: waiting, activeLast30, checkinRate, postsLast90, churches,
  };
}

app.get('/admin/jethro', async (c) => page(c, { title: 'Jethro Report', current: 'admin' }, <JethroReport {...(await jethroData(c.env))} />));

app.get('/admin/jethro.csv', async (c) => {
  const d = await jethroData(c.env);
  const rows: string[][] = [
    ['metric', 'value'],
    ['quarter', d.quarter], ['couples', String(d.couples)], ['churches', String(d.churches)],
    ['active_people_last_30_days', String(d.activeLast30)], ['together_step_completion_pct', String(d.completionRate)],
    ['couples_waiting_on_spouse', String(d.waitingOnSpouse)], ['checkin_rate_pct_last_30_days', String(d.checkinRate)],
    ['posts_and_comments_last_90_days', String(d.postsLast90)],
    ...d.byRole.map((r) => [`couples_role_${r.role}`, String(r.n)]),
    ...d.byLevel.map((r) => [`couples_at_level_${r.level}`, String(r.n)]),
  ];
  return c.text(rows.map((r) => r.join(',')).join('\n'), 200, {
    'Content-Type': 'text/csv', 'Content-Disposition': `attachment; filename="jethro-report-${d.quarter.replace(' ', '-')}.csv"`,
  });
});

// ---------- replay pipeline ----------

app.post('/webhooks/daily', async (c) => {
  const rawBody = await c.req.text();
  if (!(await verifyWebhook(c.env, c.req.raw, rawBody))) return c.text('bad signature', 401);
  let evt: any;
  try { evt = JSON.parse(rawBody); } catch { return c.text('bad json', 400); }
  if (evt?.test === 'test') return c.text('ok'); // Daily sends this when you register the webhook
  const type: string = evt?.type || '';
  const payload = evt?.payload || {};
  const room: string | null = payload.room_name || null;
  const event = room ? await c.env.DB.prepare('SELECT id FROM events WHERE daily_room_name = ?').bind(room).first<{ id: number }>() : null;

  let replayId: number | null = null;
  if (type === 'recording.ready-to-download' && payload.recording_id) {
    const r = await c.env.DB.prepare(
      `INSERT INTO replays (event_id, daily_room_name, daily_recording_id) VALUES (?, ?, ?)
       ON CONFLICT(daily_recording_id) DO UPDATE SET updated_at = datetime('now') RETURNING id`,
    ).bind(event?.id ?? null, room, payload.recording_id).first<{ id: number }>();
    replayId = r!.id;
  } else if (type === 'transcript.ready-to-download' && payload.transcript_id) {
    const existing = room ? await c.env.DB.prepare('SELECT id FROM replays WHERE daily_room_name = ? ORDER BY created_at DESC LIMIT 1').bind(room).first<{ id: number }>() : null;
    if (existing) {
      await c.env.DB.prepare('UPDATE replays SET daily_transcript_id = ? WHERE id = ?').bind(payload.transcript_id, existing.id).run();
      replayId = existing.id;
    } else {
      const r = await c.env.DB.prepare('INSERT INTO replays (event_id, daily_room_name, daily_transcript_id) VALUES (?, ?, ?) RETURNING id')
        .bind(event?.id ?? null, room, payload.transcript_id).first<{ id: number }>();
      replayId = r!.id;
    }
  } else {
    return c.text('ignored');
  }
  c.executionCtx.waitUntil(processReplay(c.env, replayId!));
  return c.text('ok');
});

/** Runs every step that has what it needs, and records what it could not do. Safe to run again. */
async function processReplay(env: Bindings, id: number): Promise<void> {
  const r = await env.DB.prepare('SELECT * FROM replays WHERE id = ?').bind(id).first<Replay>();
  if (!r) return;
  const set = (fields: Record<string, string | number | null>) => {
    const keys = Object.keys(fields);
    return env.DB.prepare(`UPDATE replays SET ${keys.map((k) => `${k} = ?`).join(', ')}, updated_at = datetime('now') WHERE id = ?`)
      .bind(...keys.map((k) => fields[k]), id).run();
  };
  const ev = r.event_id ? await env.DB.prepare('SELECT * FROM events WHERE id = ?').bind(r.event_id).first<Event>() : null;
  const title = ev?.title || `Society Session ${fmtDate(r.created_at)}`;
  try {
    let { download_url, bunny_video_id, transcript, summary, post_id } = r;

    if (!download_url && r.daily_recording_id && dailyEnabled(env)) {
      download_url = await recordingAccessLink(env, r.daily_recording_id);
      await set({ download_url });
    }
    if (!bunny_video_id && download_url && bunnyEnabled(env)) {
      bunny_video_id = await bunnyFetchFromUrl(env, title, download_url);
      await set({ bunny_video_id, status: 'uploaded' });
    }
    if (!transcript && r.daily_transcript_id && dailyEnabled(env)) {
      const link = await transcriptAccessLink(env, r.daily_transcript_id);
      const res = await fetch(link);
      if (res.ok) { transcript = await res.text(); await set({ transcript }); }
    }
    if (!summary && transcript) {
      summary = await summarizeTranscript(env, title, transcript);
      if (summary) await set({ summary, status: 'summarized' });
    }
    if (!post_id) {
      const space = await spaceBySlug(env, 'sessions');
      if (space) {
        const body = summary || `Replay of ${title}.${download_url && !bunny_video_id ? `\n\nRecording: ${download_url}` : ''}`;
        const p = await env.DB.prepare("INSERT INTO posts (space_id, title, body, kind, bunny_video_id, is_draft) VALUES (?, ?, ?, 'replay', ?, 1) RETURNING id")
          .bind(space.id, `Replay: ${title}`, body, bunny_video_id).first<{ id: number }>();
        post_id = p!.id;
        await set({ post_id, status: 'posted', error: null });
      }
    } else if (summary || bunny_video_id) {
      await env.DB.prepare('UPDATE posts SET body = COALESCE(?, body), bunny_video_id = COALESCE(?, bunny_video_id) WHERE id = ?').bind(summary, bunny_video_id, post_id).run();
      await set({ status: 'posted', error: null });
    }
  } catch (e) {
    console.error('replay pipeline', e);
    await set({ status: 'failed', error: String(e).slice(0, 400) });
  }
}

// ---------- weekly digest (cron) ----------

async function weeklyDigest(env: Bindings): Promise<void> {
  if (!env.RESEND_API_KEY) { console.log('digest skipped: no RESEND_API_KEY'); return; }
  const posts = (await env.DB.prepare(
    `SELECT p.id, p.title, s.name AS space_name, s.visible_roles FROM posts p JOIN spaces s ON s.id = p.space_id
     WHERE p.is_draft = 0 AND p.created_at >= datetime('now', '-7 days') ORDER BY p.created_at DESC LIMIT 20`,
  ).all<{ id: number; title: string; space_name: string; visible_roles: string }>()).results;
  const events = (await env.DB.prepare("SELECT * FROM events WHERE starts_at BETWEEN datetime('now') AND datetime('now', '+8 days') ORDER BY starts_at").all<Event>()).results;
  const users = (await env.DB.prepare('SELECT u.*, c.role FROM users u LEFT JOIN couples c ON c.id = u.couple_id').all<User & { role: string | null }>()).results;
  for (const u of users) {
    const role = u.role || 'member';
    const mine = posts.filter((p) => rolesInclude(p.visible_roles, role));
    const ev = events.filter((e) => rolesInclude(e.visible_roles, role));
    if (!mine.length && !ev.length) continue;
    const body = `
      ${ev.length ? `<h3>This week, live</h3><ul>${ev.map((e) => `<li><a href="${env.SITE_URL}/sessions/${e.id}">${e.title}</a>, ${fmtDate(e.starts_at)}</li>`).join('')}</ul>` : ''}
      ${mine.length ? `<h3>New in the community</h3><ul>${mine.map((p) => `<li><a href="${env.SITE_URL}/p/${p.id}">${p.title}</a> <span style="color:#6B7280">in ${p.space_name}</span></li>`).join('')}</ul>` : ''}
      <p><a href="${env.SITE_URL}/track">Open the Track</a></p>`;
    await sendEmail(env, u.email, 'This week in the Society', wrapEmail(env, 'This week in the Society', body));
  }
}

app.notFound((c) => page(c, { title: 'Not found' }, <Message title="Not found"><p>That page does not exist, or you do not have access to it.</p></Message>));

export default {
  fetch: app.fetch,
  scheduled: (_event: ScheduledEvent, env: Bindings, ctx: ExecutionContext) => ctx.waitUntil(weeklyDigest(env)),
};
