-- Bizlingo database schema (Cloudflare D1 / SQLite)

CREATE TABLE IF NOT EXISTS users (
  id                INTEGER PRIMARY KEY AUTOINCREMENT,
  email             TEXT NOT NULL UNIQUE COLLATE NOCASE,
  username          TEXT UNIQUE COLLATE NOCASE,
  role              TEXT NOT NULL DEFAULT 'student' CHECK (role IN ('student','moderator','admin')),
  hide_from_leagues INTEGER NOT NULL DEFAULT 0,
  created_at        TEXT NOT NULL DEFAULT (datetime('now')),
  last_seen         TEXT
);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash  TEXT PRIMARY KEY,
  user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at  TEXT NOT NULL DEFAULT (datetime('now')),
  expires_at  TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);

-- One row per sign-in attempt, deleted when the attempt completes
CREATE TABLE IF NOT EXISTS auth_states (
  state       TEXT PRIMARY KEY,
  verifier    TEXT NOT NULL,
  nonce       TEXT NOT NULL,
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Every answer a signed-in student gives
CREATE TABLE IF NOT EXISTS answers (
  id        INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id   INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  ts        TEXT NOT NULL DEFAULT (datetime('now')),
  day       TEXT NOT NULL,              -- YYYY-MM-DD in Europe/Bratislava
  course    TEXT NOT NULL,              -- 'I' (IGCSE) or 'A' (A level)
  mode      TEXT NOT NULL,              -- sk, def, sen, qf
  term_id   INTEGER NOT NULL,
  correct   INTEGER NOT NULL,
  hint      INTEGER NOT NULL DEFAULT 0,
  xp        INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_answers_user_day ON answers(user_id, day);

-- Per-day totals: drive weekly and monthly league tables
CREATE TABLE IF NOT EXISTS daily_xp (
  user_id  INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  day      TEXT NOT NULL,
  xp       INTEGER NOT NULL DEFAULT 0,
  answers  INTEGER NOT NULL DEFAULT 0,
  correct  INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, day)
);
CREATE INDEX IF NOT EXISTS idx_daily_day ON daily_xp(day);

CREATE TABLE IF NOT EXISTS user_stats (
  user_id      INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  xp_total     INTEGER NOT NULL DEFAULT 0,
  streak       INTEGER NOT NULL DEFAULT 0,
  best_streak  INTEGER NOT NULL DEFAULT 0,
  last_day     TEXT
);

-- Mastery per term: score = correct answers in a row (2+ = mastered)
CREATE TABLE IF NOT EXISTS term_progress (
  user_id  INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  term_id  INTEGER NOT NULL,
  score    INTEGER NOT NULL DEFAULT 0,
  seen     INTEGER NOT NULL DEFAULT 0,
  wrong    INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, term_id)
);

-- Record of role changes and renames made by staff
CREATE TABLE IF NOT EXISTS audit_log (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  actor_id   INTEGER NOT NULL,
  action     TEXT NOT NULL,
  target_id  INTEGER,
  detail     TEXT,
  ts         TEXT NOT NULL DEFAULT (datetime('now'))
);
