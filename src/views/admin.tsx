import type { Couple, Event, Level, Replay, Resource, Space, User } from '../types';
import { ROLES, ROLE_LABEL } from '../types';
import { fmtDate, fmtDateTime, fmtBytes } from '../util';

const AdminNav = ({ current }: { current: string }) => (
  <nav class="subnav">
    {[
      ['', 'Overview'], ['couples', 'Couples'], ['spaces', 'Spaces'], ['levels', 'The Track'],
      ['events', 'Sessions'], ['vault', 'The Vault'], ['replays', 'Replays'], ['jethro', 'Jethro Report'],
    ].map(([slug, label]) => <a href={`/admin${slug ? '/' + slug : ''}`} class={current === slug ? 'on' : ''}>{label}</a>)}
  </nav>
);

export const AdminShell = ({ current, title, children }: { current: string; title: string; children?: any }) => (
  <>
    <section class="hero-sm"><p class="eyebrow">Admin</p><h1>{title}</h1></section>
    <AdminNav current={current} />
    {children}
  </>
);

export const AdminOverview = (p: {
  couples: number; users: number; posts: number; pendingReplays: number; launched: boolean;
  keys: Record<string, boolean>;
}) => (
  <AdminShell current="" title="Overview">
    <div class="grid-3">
      <div class="card card-pad stat"><strong>{p.couples}</strong><span>couples</span></div>
      <div class="card card-pad stat"><strong>{p.users}</strong><span>people</span></div>
      <div class="card card-pad stat"><strong>{p.posts}</strong><span>posts</span></div>
    </div>
    <div class="grid-2">
      <div class="card card-pad">
        <h3>Launch</h3>
        <p class="muted small">Pre-launch, new couples get the Member role and see only public spaces. Spaces limited to Founding or Early stay hidden either way. This switch only changes the homepage wording.</p>
        <form method="post" action="/admin/launch"><button class="btn btn-secondary btn-sm">{p.launched ? 'Mark as pre-launch' : 'Mark as launched'}</button></form>
      </div>
      <div class="card card-pad">
        <h3>Integrations</h3>
        <ul class="plain">
          {Object.entries(p.keys).map(([k, on]) => <li><span class={on ? 'dot on' : 'dot'}></span> {k}: {on ? 'configured' : 'not set'}</li>)}
        </ul>
        <form method="post" action="/admin/test-email"><button class="btn btn-secondary btn-sm">Send me a test email</button></form>
        {p.pendingReplays ? <p><a href="/admin/replays">{p.pendingReplays} replays need attention</a></p> : null}
      </div>
    </div>
  </AdminShell>
);

export const AdminCouples = (p: { couples: (Couple & { members: string; member_count: number })[]; unattached: User[] }) => (
  <AdminShell current="couples" title="Couples">
    <details class="card card-pad composer"><summary>Add a couple by hand</summary>
      <form method="post" action="/admin/couples" class="form">
        <label>Couple name<input name="name" required /></label>
        <label>Join date<input name="join_date" type="date" required /></label>
        <label>Role<select name="role">{ROLES.map((r) => <option value={r}>{ROLE_LABEL[r]}</option>)}</select></label>
        <fieldset><legend>Spouse 1</legend><label>Name<input name="name_a" required /></label><label>Email<input name="email_a" type="email" required /></label></fieldset>
        <fieldset><legend>Spouse 2</legend><label>Name<input name="name_b" /></label><label>Email<input name="email_b" type="email" /></label></fieldset>
        <button class="btn btn-primary btn-sm">Add couple</button>
      </form>
    </details>
    <table class="table">
      <thead><tr><th>Couple</th><th>Members</th><th>Joined</th><th>Role</th><th></th></tr></thead>
      <tbody>
        {p.couples.map((c) => (
          <tr>
            <td><strong>{c.name}</strong><br /><span class="muted small">{c.church}</span></td>
            <td class="small">{c.members}</td>
            <td>
              <form method="post" action={`/admin/couples/${c.id}`} class="inline">
                <input type="date" name="join_date" value={c.join_date} />
                <select name="role">{ROLES.map((r) => <option value={r} selected={c.role === r}>{ROLE_LABEL[r]}</option>)}</select>
                <button class="btn btn-ghost btn-sm">Save</button>
              </form>
            </td>
            <td><span class="chip">{ROLE_LABEL[c.role]}</span></td>
            <td>
              {c.member_count < 2 && p.unattached.length ? (
                <form method="post" action={`/admin/couples/${c.id}/attach`} class="inline">
                  <select name="user_id">{p.unattached.map((u) => <option value={String(u.id)}>{u.name} ({u.email})</option>)}</select>
                  <button class="btn btn-ghost btn-sm">Attach</button>
                </form>
              ) : null}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
    {p.unattached.length ? <p class="muted small">{p.unattached.length} people are not attached to any couple.</p> : null}
  </AdminShell>
);

export const AdminSpaces = (p: { spaces: Space[] }) => (
  <AdminShell current="spaces" title="Spaces">
    <details class="card card-pad composer"><summary>New space</summary>
      <form method="post" action="/admin/spaces" class="form">
        <label>Name<input name="name" required /></label>
        <label>Description<input name="description" /></label>
        <label>Who can see it<RoleChecks value="founding,early,member" /></label>
        <button class="btn btn-primary btn-sm">Create</button>
      </form>
    </details>
    <table class="table">
      <thead><tr><th>Space</th><th>Kind</th><th>Visible to</th><th></th></tr></thead>
      <tbody>{p.spaces.map((s) => (
        <tr>
          <td><strong>{s.name}</strong><br /><span class="muted small">/s/{s.slug}</span></td>
          <td>{s.kind}</td>
          <td><form method="post" action={`/admin/spaces/${s.id}`} class="inline"><RoleChecks value={s.visible_roles} /><input type="number" name="position" value={String(s.position)} style="width:4em" /><button class="btn btn-ghost btn-sm">Save</button></form></td>
          <td>{s.kind === 'feed' ? <form method="post" action={`/admin/spaces/${s.id}/delete`} onsubmit="return confirm('Delete this space and all its posts?')"><button class="btn btn-ghost btn-sm">Delete</button></form> : null}</td>
        </tr>
      ))}</tbody>
    </table>
  </AdminShell>
);

const RoleChecks = ({ value }: { value: string }) => (
  <span class="checks">
    {ROLES.map((r) => <label class="check"><input type="checkbox" name="roles" value={r} checked={value.split(',').includes(r)} /> {ROLE_LABEL[r]}</label>)}
  </span>
);

export const AdminLevels = (p: { levels: Level[] }) => (
  <AdminShell current="levels" title="The Track">
    <p class="muted">Ten levels, 30 days apart from each couple's join date. Edit names, teaching and the together step here.</p>
    {p.levels.map((l) => (
      <details class="card card-pad composer">
        <summary>Level {l.number}: {l.name}</summary>
        <form method="post" action={`/admin/levels/${l.number}`} class="form">
          <label>Name<input name="name" value={l.name} required /></label>
          <label>One-line summary<input name="summary" value={l.summary || ''} /></label>
          <label>Teaching<textarea name="body" rows={8}>{l.body}</textarea></label>
          <label>Together step<textarea name="together_step" rows={3}>{l.together_step}</textarea></label>
          <label>Bunny video id <small>optional</small><input name="bunny_video_id" value={l.bunny_video_id || ''} /></label>
          <button class="btn btn-primary btn-sm">Save level {l.number}</button>
        </form>
      </details>
    ))}
  </AdminShell>
);

export const AdminEvents = (p: { events: Event[]; dailyConfigured: boolean }) => (
  <AdminShell current="events" title="Society Sessions">
    {!p.dailyConfigured ? <p class="error">Daily is not configured. Sessions can be scheduled, but no live room is created until a DAILY_API_KEY is set.</p> : null}
    <details class="card card-pad composer" open><summary>Schedule a session</summary>
      <form method="post" action="/admin/events" class="form">
        <label>Title<input name="title" required /></label>
        <label>Description<textarea name="description" rows={3}></textarea></label>
        <label>Starts (UTC)<input name="starts_at" type="datetime-local" required /></label>
        <label>Length in minutes<input name="duration_min" type="number" value="60" /></label>
        <label>Who can join<RoleChecks value="founding,early,member" /></label>
        <button class="btn btn-primary btn-sm">Schedule</button>
      </form>
    </details>
    <table class="table">
      <thead><tr><th>Session</th><th>When</th><th>Room</th><th></th></tr></thead>
      <tbody>{p.events.map((e) => (
        <tr>
          <td><a href={`/sessions/${e.id}`}>{e.title}</a></td>
          <td class="small">{fmtDateTime(e.starts_at)}</td>
          <td class="small">{e.daily_room_url ? e.daily_room_name : 'none'}</td>
          <td>
            {!e.daily_room_url && p.dailyConfigured ? <form method="post" action={`/admin/events/${e.id}/room`} class="inline"><button class="btn btn-ghost btn-sm">Create room</button></form> : null}
            <form method="post" action={`/admin/events/${e.id}/delete`} class="inline" onsubmit="return confirm('Delete this session?')"><button class="btn btn-ghost btn-sm">Delete</button></form>
          </td>
        </tr>
      ))}</tbody>
    </table>
  </AdminShell>
);

export const AdminVault = (p: { resources: Resource[] }) => (
  <AdminShell current="vault" title="The Vault">
    <details class="card card-pad composer" open><summary>Upload a file</summary>
      <form method="post" action="/admin/vault" enctype="multipart/form-data" class="form">
        <label>Title<input name="title" required /></label>
        <label>Description<input name="description" /></label>
        <label>File<input name="file" type="file" required /></label>
        <label>Who can download<RoleChecks value="founding,early,member" /></label>
        <button class="btn btn-primary btn-sm">Upload</button>
      </form>
    </details>
    <table class="table">
      <thead><tr><th>File</th><th>Size</th><th>Visible to</th><th></th></tr></thead>
      <tbody>{p.resources.map((r) => (
        <tr>
          <td><strong>{r.title}</strong><br /><span class="muted small">{r.filename}</span></td>
          <td class="small">{fmtBytes(r.size)}</td>
          <td class="small">{r.visible_roles}</td>
          <td><form method="post" action={`/admin/vault/${r.id}/delete`} onsubmit="return confirm('Delete this file?')"><button class="btn btn-ghost btn-sm">Delete</button></form></td>
        </tr>
      ))}</tbody>
    </table>
  </AdminShell>
);

export const AdminReplays = (p: { replays: (Replay & { event_title: string | null })[]; keys: Record<string, boolean> }) => (
  <AdminShell current="replays" title="Replay pipeline">
    <p class="muted">
      When a Society Session ends, Daily sends a webhook here. The recording is pulled into Bunny Stream, the transcript is summarized, and a draft replay post appears in Sessions for you to publish.
    </p>
    <ul class="plain small">
      {Object.entries(p.keys).map(([k, on]) => <li><span class={on ? 'dot on' : 'dot'}></span> {k}</li>)}
    </ul>
    <p class="small muted">Webhook URL to paste into Daily: <code>/webhooks/daily</code> on this site, events <code>recording.ready-to-download</code> and <code>transcript.ready-to-download</code>.</p>
    <table class="table">
      <thead><tr><th>Session</th><th>Status</th><th>Bunny</th><th>Post</th><th></th></tr></thead>
      <tbody>{p.replays.map((r) => (
        <tr>
          <td>{r.event_title || r.daily_room_name || r.daily_recording_id}<br /><span class="muted small">{fmtDate(r.created_at)}</span></td>
          <td><span class={r.status === 'failed' ? 'chip chip-wait' : 'chip'}>{r.status}</span>{r.error ? <><br /><span class="small error">{r.error}</span></> : null}</td>
          <td class="small">{r.bunny_video_id || ''}</td>
          <td>{r.post_id ? <a href={`/p/${r.post_id}`}>open</a> : ''}</td>
          <td><form method="post" action={`/admin/replays/${r.id}/retry`}><button class="btn btn-ghost btn-sm">Run again</button></form></td>
        </tr>
      ))}</tbody>
    </table>
    {!p.replays.length ? <p class="muted">No recordings have arrived yet.</p> : null}
  </AdminShell>
);

export const JethroReport = (p: {
  quarter: string;
  couples: number;
  byRole: { role: string; n: number }[];
  byLevel: { level: number; n: number }[];
  completionRate: number;
  waitingOnSpouse: number;
  activeLast30: number;
  checkinRate: number;
  postsLast90: number;
  churches: number;
}) => (
  <AdminShell current="jethro" title="The Jethro Report">
    <p class="muted">A quarterly, anonymized pulse for partner pastors. No names, no emails, nothing per person. Counts only.</p>
    <p class="eyebrow">{p.quarter}</p>
    <div class="grid-3">
      <div class="card card-pad stat"><strong>{p.couples}</strong><span>couples in the Society</span></div>
      <div class="card card-pad stat"><strong>{p.churches}</strong><span>churches represented</span></div>
      <div class="card card-pad stat"><strong>{p.activeLast30}</strong><span>people active in the last 30 days</span></div>
      <div class="card card-pad stat"><strong>{p.completionRate}%</strong><span>of opened together steps finished by both spouses</span></div>
      <div class="card card-pad stat"><strong>{p.waitingOnSpouse}</strong><span>couples where one spouse is waiting on the other</span></div>
      <div class="card card-pad stat"><strong>{p.checkinRate}%</strong><span>average Thrive Tracker check-in rate, last 30 days</span></div>
    </div>
    <div class="grid-2">
      <div class="card card-pad">
        <h3>Where couples are on the Track</h3>
        <table class="table small"><tbody>{p.byLevel.map((r) => <tr><td>Level {r.level}</td><td><div class="bar" style={`--w:${p.couples ? Math.round((r.n / p.couples) * 100) : 0}%`}></div></td><td>{r.n}</td></tr>)}</tbody></table>
      </div>
      <div class="card card-pad">
        <h3>Membership</h3>
        <table class="table small"><tbody>{p.byRole.map((r) => <tr><td>{ROLE_LABEL[r.role as keyof typeof ROLE_LABEL] || r.role}</td><td>{r.n}</td></tr>)}</tbody></table>
        <p class="small muted">{p.postsLast90} posts and comments in the last 90 days.</p>
      </div>
    </div>
    <p><a class="btn btn-secondary btn-sm" href="/admin/jethro.csv">Download as CSV →</a></p>
  </AdminShell>
);
