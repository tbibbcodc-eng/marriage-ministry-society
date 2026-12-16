-- Marriage & Ministry Society: initial schema

CREATE TABLE couples (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  join_date TEXT NOT NULL,            -- ISO date, every Track unlock is computed from this
  role TEXT NOT NULL DEFAULT 'member', -- founding | early | member
  church TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  name TEXT NOT NULL,
  couple_id INTEGER REFERENCES couples(id) ON DELETE SET NULL,
  is_admin INTEGER NOT NULL DEFAULT 0,
  last_seen_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_users_couple ON users(couple_id);

CREATE TABLE magic_links (
  token TEXT PRIMARY KEY,
  email TEXT NOT NULL COLLATE NOCASE,
  expires_at TEXT NOT NULL,
  used_at TEXT
);

CREATE TABLE sessions (
  id TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_sessions_user ON sessions(user_id);

CREATE TABLE spaces (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  description TEXT,
  kind TEXT NOT NULL DEFAULT 'feed',      -- feed | sessions | vault | track
  visible_roles TEXT NOT NULL DEFAULT 'founding,early,member',
  position INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE posts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  space_id INTEGER NOT NULL REFERENCES spaces(id) ON DELETE CASCADE,
  user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL DEFAULT '',
  kind TEXT NOT NULL DEFAULT 'post',      -- post | replay
  bunny_video_id TEXT,
  is_draft INTEGER NOT NULL DEFAULT 0,
  pinned INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_posts_space ON posts(space_id, created_at);

CREATE TABLE comments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  parent_id INTEGER REFERENCES comments(id) ON DELETE CASCADE,
  body TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_comments_post ON comments(post_id, created_at);

CREATE TABLE resources (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  description TEXT,
  r2_key TEXT NOT NULL,
  filename TEXT NOT NULL,
  content_type TEXT,
  size INTEGER,
  visible_roles TEXT NOT NULL DEFAULT 'founding,early,member',
  uploaded_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  description TEXT,
  starts_at TEXT NOT NULL,                -- ISO datetime, UTC
  duration_min INTEGER NOT NULL DEFAULT 60,
  daily_room_name TEXT,
  daily_room_url TEXT,
  visible_roles TEXT NOT NULL DEFAULT 'founding,early,member',
  created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- The Track: ten levels, 30 days apart, counted from each couple's join date.
CREATE TABLE levels (
  number INTEGER PRIMARY KEY,             -- 1..10
  name TEXT NOT NULL,
  summary TEXT,
  body TEXT NOT NULL DEFAULT '',          -- the teaching for the level
  together_step TEXT NOT NULL DEFAULT '', -- the couples step both spouses must complete
  bunny_video_id TEXT
);

-- One row per spouse per level once they mark the together step done.
CREATE TABLE step_completions (
  level_number INTEGER NOT NULL REFERENCES levels(number) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  completed_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (level_number, user_id)
);

-- Thrive Tracker: one check-in per person per day.
CREATE TABLE checkins (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  day TEXT NOT NULL,                      -- YYYY-MM-DD
  note TEXT,
  PRIMARY KEY (user_id, day)
);

-- Replay pipeline: Daily recording -> Bunny -> summary -> draft post.
CREATE TABLE replays (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  event_id INTEGER REFERENCES events(id) ON DELETE SET NULL,
  daily_room_name TEXT,
  daily_recording_id TEXT UNIQUE,
  daily_transcript_id TEXT,
  download_url TEXT,
  bunny_video_id TEXT,
  transcript TEXT,
  summary TEXT,
  status TEXT NOT NULL DEFAULT 'new',     -- new | uploaded | summarized | posted | failed
  post_id INTEGER REFERENCES posts(id) ON DELETE SET NULL,
  error TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
INSERT INTO settings (key, value) VALUES ('launched', '0');
