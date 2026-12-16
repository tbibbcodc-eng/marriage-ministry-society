import type { Comment, Event, Post, Space, Viewer } from '../types';
import type { LevelState } from '../drip';
import { Html } from './layout';
import { fmtDate, fmtDateTime, renderText, timeAgo } from '../util';

export const Home = (p: {
  viewer: Viewer;
  current: LevelState | null;
  next: LevelState | null;
  nextEvent: Event | null;
  recent: Post[];
  spaces: Space[];
  checkedInToday: boolean;
  streak: number;
  round: number;
}) => {
  const v = p.viewer;
  const first = v.user.name.split(' ')[0];
  return (
    <>
      <section class="hero-sm">
        <p class="eyebrow">The Society</p>
        <h1>Welcome back, {first}.</h1>
        {!v.couple ? (
          <p class="error">Your account is not attached to a couple yet. Ask an admin to attach you.</p>
        ) : !v.spouse ? (
          <p class="muted">Your spouse has not signed in yet. The Track opens level by level only when you both finish each together step.</p>
        ) : null}
      </section>

      <div class="grid-3">
        <a class="card card-pad tile" href="/track">
          <p class="eyebrow">Current level</p>
          {p.current ? (
            <>
              <h2>Level {p.current.level.number}<br />{p.current.level.name}</h2>
              <p class="muted">{p.current.level.summary}</p>
              <div class="chips">
                <span class={p.current.meDone ? 'chip chip-done' : 'chip'}>{p.current.meDone ? 'You: done' : 'You: together step open'}</span>
                <span class={p.current.spouseDone ? 'chip chip-done' : 'chip'}>
                  {v.spouse ? (p.current.spouseDone ? `${v.spouse.name.split(' ')[0]}: done` : `${v.spouse.name.split(' ')[0]}: not yet`) : 'Spouse: not joined'}
                </span>
              </div>
            </>
          ) : (
            <h2>The Track opens when you join a couple.</h2>
          )}
          {p.next ? (
            <p class="small muted">
              Level {p.next.level.number} drips on {fmtDate(p.next.unlockDate)}
              {p.next.waitingOn.length ? `, once ${p.next.waitingOn.join(' and ')} ${p.next.waitingOn.length > 1 ? 'finish' : 'finishes'} level ${p.next.level.number - 1}.` : '.'}
            </p>
          ) : null}
        </a>

        <div class="card card-pad tile">
          <p class="eyebrow">Together step</p>
          {p.current ? (
            <>
              <p>{p.current.level.together_step}</p>
              {p.current.meDone ? (
                <span class="chip chip-done">You marked this done</span>
              ) : (
                <form method="post" action={`/track/${p.current.level.number}/done`}>
                  <button class="btn btn-primary btn-sm">Mark my part done →</button>
                </form>
              )}
            </>
          ) : <p class="muted">Nothing yet.</p>}
        </div>

        <div class="card card-pad tile">
          <p class="eyebrow">Thrive Tracker</p>
          <div class="ring" style={`--pct:${Math.round((p.round / 30) * 100)}`}>
            <strong>{p.round}</strong><span>of 30 days</span>
          </div>
          <p class="small muted">{p.streak} day streak</p>
          {p.checkedInToday ? (
            <span class="chip chip-done">Checked in today</span>
          ) : (
            <form method="post" action="/checkin"><button class="btn btn-dark btn-sm">Check in</button></form>
          )}
        </div>
      </div>

      <div class="grid-2">
        <div class="card card-pad">
          <p class="eyebrow">Live this week</p>
          {p.nextEvent ? (
            <>
              <h3>{p.nextEvent.title}</h3>
              <p class="muted">{fmtDateTime(p.nextEvent.starts_at)}</p>
              <a class="btn btn-secondary btn-sm" href={`/sessions/${p.nextEvent.id}`}>Save my seat →</a>
            </>
          ) : <p class="muted">No Society Session scheduled yet.</p>}
        </div>
        <div class="card card-pad">
          <p class="eyebrow">Your spaces</p>
          <ul class="plain">
            {p.spaces.map((s) => <li><a href={s.kind === 'feed' ? `/s/${s.slug}` : `/${s.kind === 'track' ? 'track' : s.kind}`}>{s.name}</a> <span class="muted small">{s.description}</span></li>)}
          </ul>
        </div>
      </div>

      <section>
        <h2>Recent in the community</h2>
        {p.recent.length ? <PostList posts={p.recent} /> : <p class="muted">Nothing posted yet. Be the first in <a href="/s/welcome">Welcome</a>.</p>}
      </section>
    </>
  );
};

export const PostList = ({ posts }: { posts: Post[] }) => (
  <div class="post-list">
    {posts.map((post) => (
      <a class="card post-row" href={`/p/${post.id}`}>
        <div>
          <h3>{post.pinned ? <span class="pin">Pinned</span> : null}{post.kind === 'replay' ? <span class="chip">Replay</span> : null} {post.title}</h3>
          <p class="muted small">{post.author_name || 'The Society'} · {timeAgo(post.created_at)} · {post.comment_count || 0} comments</p>
        </div>
      </a>
    ))}
  </div>
);

export const SpacePage = (p: { space: Space; posts: Post[]; viewer: Viewer }) => (
  <>
    <section class="hero-sm">
      <p class="eyebrow">Space</p>
      <h1>{p.space.name}</h1>
      <p class="muted">{p.space.description}</p>
    </section>
    <details class="card card-pad composer">
      <summary>Write a post</summary>
      <form method="post" action={`/s/${p.space.slug}/posts`} class="form">
        <label>Title<input name="title" required maxlength={140} /></label>
        <label>Body<textarea name="body" rows={6} placeholder="Plain text. **bold** and links work."></textarea></label>
        <button class="btn btn-primary">Post →</button>
      </form>
    </details>
    {p.posts.length ? <PostList posts={p.posts} /> : <p class="muted">No posts yet.</p>}
  </>
);

export const PostPage = (p: { post: Post; space: Space; comments: Comment[]; viewer: Viewer; embedUrl: string | null }) => {
  const top = p.comments.filter((c) => !c.parent_id);
  const replies = (id: number) => p.comments.filter((c) => c.parent_id === id);
  const CommentView = ({ c }: { c: Comment }) => (
    <div class="comment">
      <p class="small muted"><strong>{c.author_name || 'Member'}</strong> · {timeAgo(c.created_at)}</p>
      <Html html={renderText(c.body)} />
      <details class="reply">
        <summary>Reply</summary>
        <form method="post" action={`/p/${p.post.id}/comments`} class="form">
          <input type="hidden" name="parent_id" value={String(c.id)} />
          <textarea name="body" rows={3} required></textarea>
          <button class="btn btn-secondary btn-sm">Reply →</button>
        </form>
      </details>
      <div class="replies">{replies(c.id).map((r) => <CommentView c={r} />)}</div>
    </div>
  );
  return (
    <article class="narrow-md">
      <p class="eyebrow"><a href={`/s/${p.space.slug}`}>{p.space.name}</a></p>
      <h1>{p.post.title}</h1>
      <p class="muted small">{p.post.author_name || 'The Society'} · {fmtDate(p.post.created_at)}{p.post.is_draft ? ' · DRAFT' : ''}</p>
      {p.embedUrl ? (
        <div class="video"><iframe src={p.embedUrl} loading="lazy" allow="accelerometer; gyroscope; autoplay; encrypted-media; picture-in-picture" allowfullscreen></iframe></div>
      ) : null}
      <div class="prose"><Html html={renderText(p.post.body)} /></div>
      {p.viewer.isAdmin ? (
        <div class="admin-row">
          <form method="post" action={`/p/${p.post.id}/pin`}><button class="btn btn-ghost btn-sm">{p.post.pinned ? 'Unpin' : 'Pin'}</button></form>
          {p.post.is_draft ? <form method="post" action={`/p/${p.post.id}/publish`}><button class="btn btn-primary btn-sm">Publish</button></form> : null}
          <form method="post" action={`/p/${p.post.id}/delete`} onsubmit="return confirm('Delete this post?')"><button class="btn btn-ghost btn-sm">Delete</button></form>
        </div>
      ) : null}
      <section class="comments">
        <h2>{p.comments.length} comments</h2>
        <form method="post" action={`/p/${p.post.id}/comments`} class="form">
          <textarea name="body" rows={3} required placeholder="Add to the conversation"></textarea>
          <button class="btn btn-primary btn-sm">Comment →</button>
        </form>
        {top.map((c) => <CommentView c={c} />)}
      </section>
    </article>
  );
};

export const TrackPage = (p: { viewer: Viewer; states: LevelState[] }) => {
  const v = p.viewer;
  return (
    <>
      <section class="hero-sm">
        <p class="eyebrow">The Track</p>
        <h1>Ten levels. Relational Distress to Multiplier.</h1>
        <p class="muted">
          {v.couple ? <>Counting from your join date, {fmtDate(v.couple.join_date)}. A level opens every 30 days, and only once you have both finished the together step before it.</> : 'Join a couple to start.'}
        </p>
      </section>
      <ol class="levels">
        {p.states.map((s) => (
          <li class={`level level-${s.status}`}>
            <span class="num">{s.level.number}</span>
            <div class="level-body">
              <h3>{s.status === 'locked_date' || s.status === 'locked_spouse' || s.status === 'locked_both' ? <a href={`/track/${s.level.number}`}>{s.level.name}</a> : <a href={`/track/${s.level.number}`}>{s.level.name}</a>}</h3>
              <p class="muted small">{s.level.summary}</p>
              <p class="small">
                {s.status === 'done' ? <span class="chip chip-done">Both done</span> : null}
                {s.status === 'open' ? <span class="chip chip-open">Open</span> : null}
                {s.status === 'locked_date' ? <span class="chip">Drips {fmtDate(s.unlockDate)}</span> : null}
                {s.status === 'locked_spouse' ? <span class="chip chip-wait">Waiting on {s.waitingOn.join(' and ')} to finish level {s.level.number - 1}</span> : null}
                {s.status === 'locked_both' ? <span class="chip">Drips {fmtDate(s.unlockDate)}, after level {s.level.number - 1} is done by both</span> : null}
              </p>
            </div>
          </li>
        ))}
      </ol>
    </>
  );
};

export const LevelPage = (p: { viewer: Viewer; state: LevelState; embedUrl: string | null }) => {
  const s = p.state;
  const locked = s.status.startsWith('locked');
  const spouseFirst = p.viewer.spouse?.name.split(' ')[0];
  return (
    <article class="narrow-md">
      <p class="eyebrow"><a href="/track">The Track</a> · Level {s.level.number}</p>
      <h1>{s.level.name}</h1>
      <p class="lede">{s.level.summary}</p>
      {locked ? (
        <div class="card card-pad locked">
          <h3>Locked</h3>
          {s.status === 'locked_date' || s.status === 'locked_both' ? <p>This level drips on <strong>{fmtDate(s.unlockDate)}</strong>, counted from your join date.</p> : null}
          {s.waitingOn.length ? <p>It also needs <strong>{s.waitingOn.join(' and ')}</strong> to finish the together step for level {s.level.number - 1}, {s.prevLevelName}.</p> : null}
          <a class="btn btn-secondary btn-sm" href="/track">Back to the Track</a>
        </div>
      ) : (
        <>
          {p.embedUrl ? <div class="video"><iframe src={p.embedUrl} loading="lazy" allowfullscreen></iframe></div> : null}
          <div class="prose"><Html html={renderText(s.level.body || 'No teaching added for this level yet.')} /></div>
          <div class="card card-pad together">
            <p class="eyebrow">Together step</p>
            <p>{s.level.together_step}</p>
            <div class="chips">
              <span class={s.meDone ? 'chip chip-done' : 'chip'}>You: {s.meDone ? 'done' : 'not yet'}</span>
              <span class={s.spouseDone ? 'chip chip-done' : 'chip'}>{spouseFirst || 'Spouse'}: {s.spouseDone ? 'done' : p.viewer.spouse ? 'not yet' : 'not joined'}</span>
            </div>
            {s.meDone ? (
              <form method="post" action={`/track/${s.level.number}/undo`}><button class="btn btn-ghost btn-sm">Undo my mark</button></form>
            ) : (
              <form method="post" action={`/track/${s.level.number}/done`}><button class="btn btn-primary">We did this, mark my part →</button></form>
            )}
            {s.meDone && !s.spouseDone && p.viewer.spouse ? <p class="small muted">The next level stays shut until {spouseFirst} marks this too. They can see that you are waiting.</p> : null}
          </div>
        </>
      )}
    </article>
  );
};

export const SessionsPage = (p: { upcoming: Event[]; past: Event[]; replays: Post[]; isAdmin: boolean }) => (
  <>
    <section class="hero-sm">
      <p class="eyebrow">Society Sessions</p>
      <h1>Live classes for married couples who serve.</h1>
    </section>
    <div class="grid-2">
      <section>
        <h2>Upcoming</h2>
        {p.upcoming.length ? p.upcoming.map((e) => (
          <a class="card card-pad event" href={`/sessions/${e.id}`}>
            <p class="eyebrow">{fmtDateTime(e.starts_at)}</p>
            <h3>{e.title}</h3>
            <p class="muted small">{e.description}</p>
            <span class="link">Save my seat →</span>
          </a>
        )) : <p class="muted">Nothing scheduled.{p.isAdmin ? <> <a href="/admin/events">Schedule one.</a></> : null}</p>}
      </section>
      <section>
        <h2>Replays</h2>
        {p.replays.length ? <PostList posts={p.replays} /> : <p class="muted">Replays post here automatically after each session.</p>}
      </section>
    </div>
  </>
);

export const EventPage = (p: { event: Event; viewer: Viewer; roomUrl: string | null; dailyConfigured: boolean; isLiveWindow: boolean }) => (
  <article>
    <p class="eyebrow"><a href="/sessions">Society Sessions</a></p>
    <h1>{p.event.title}</h1>
    <p class="muted">{fmtDateTime(p.event.starts_at)} · {p.event.duration_min} min</p>
    <div class="prose"><Html html={renderText(p.event.description || '')} /></div>
    {p.roomUrl ? (
      <div class="room">
        <iframe src={p.roomUrl} allow="camera; microphone; fullscreen; speaker; display-capture; autoplay" allowfullscreen></iframe>
      </div>
    ) : !p.dailyConfigured ? (
      <div class="card card-pad dev"><p><strong>Live rooms are off.</strong> Add a Daily API key and this page becomes the room.</p></div>
    ) : !p.isLiveWindow ? (
      <div class="card card-pad"><p>The room opens 30 minutes before start. Come back then.</p></div>
    ) : (
      <div class="card card-pad"><p>This session has no room yet. An admin can create one from the admin panel.</p></div>
    )}
  </article>
);

export const VaultPage = (p: { resources: { id: number; title: string; description: string | null; filename: string; size: number | null; created_at: string }[]; fmtBytes: (n: number | null) => string }) => (
  <>
    <section class="hero-sm">
      <p class="eyebrow">The Vault</p>
      <h1>Downloads, worksheets and Cheat Codes.</h1>
    </section>
    {p.resources.length ? (
      <div class="post-list">
        {p.resources.map((r) => (
          <a class="card post-row" href={`/vault/${r.id}/download`}>
            <div>
              <h3>{r.title}</h3>
              <p class="muted small">{r.description} {r.filename} · {p.fmtBytes(r.size)}</p>
            </div>
            <span class="link">Download ↓</span>
          </a>
        ))}
      </div>
    ) : <p class="muted">Nothing in the Vault yet.</p>}
  </>
);

export const MePage = (p: { viewer: Viewer; devInviteLink?: string | null }) => {
  const v = p.viewer;
  return (
    <section class="narrow">
      <h1>Your account</h1>
      <div class="card card-pad">
        <p><strong>{v.user.name}</strong><br /><span class="muted">{v.user.email}</span></p>
        {v.couple ? (
          <>
            <p><strong>Couple:</strong> {v.couple.name}<br /><strong>Joined:</strong> {fmtDate(v.couple.join_date)}<br /><strong>Role:</strong> {v.couple.role}</p>
            <p><strong>Spouse:</strong> {v.spouse ? `${v.spouse.name} (${v.spouse.email})` : 'not signed in yet'}</p>
          </>
        ) : <p class="error">Not attached to a couple.</p>}
      </div>
      <form method="post" action="/me" class="form card card-pad">
        <label>Your name<input name="name" value={v.user.name} required /></label>
        <button class="btn btn-secondary btn-sm">Save</button>
      </form>
      <form method="post" action="/logout"><button class="btn btn-ghost">Sign out</button></form>
    </section>
  );
};
