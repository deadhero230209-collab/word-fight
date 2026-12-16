-- Word Fight — PostgreSQL reference schema (Spec Section 6 + personal review list)
-- Ready to plug in via Drizzle / Prisma when upgrading from the MVP JsonStore.

CREATE TYPE game_mode AS ENUM ('common', 'all_include');

CREATE TABLE users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  username VARCHAR(32) UNIQUE NOT NULL,
  email VARCHAR(255) UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  avatar_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE ratings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  mode game_mode NOT NULL,
  elo INTEGER NOT NULL DEFAULT 1000,
  matches_played INTEGER NOT NULL DEFAULT 0,
  wins INTEGER NOT NULL DEFAULT 0,
  losses INTEGER NOT NULL DEFAULT 0,
  current_streak INTEGER NOT NULL DEFAULT 0,
  best_elo INTEGER NOT NULL DEFAULT 1000,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, mode)
);

CREATE TABLE matches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  mode game_mode NOT NULL,
  is_bot_match BOOLEAN NOT NULL DEFAULT FALSE,
  bot_level SMALLINT,
  player1_id UUID NOT NULL REFERENCES users(id),
  player2_id UUID REFERENCES users(id),
  winner_id UUID REFERENCES users(id),
  score_p1 SMALLINT NOT NULL DEFAULT 0,
  score_p2 SMALLINT NOT NULL DEFAULT 0,
  max_word_length SMALLINT NOT NULL DEFAULT 1,
  elo_delta_p1 SMALLINT NOT NULL DEFAULT 0,
  elo_delta_p2 SMALLINT NOT NULL DEFAULT 0,
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ended_at TIMESTAMPTZ
);

CREATE TABLE match_words (
  id BIGSERIAL PRIMARY KEY,
  match_id UUID NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
  round_number SMALLINT NOT NULL,
  player_id UUID REFERENCES users(id),
  word VARCHAR(45) NOT NULL,
  word_length SMALLINT NOT NULL,
  response_time_ms INTEGER NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE user_vocab (
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  word VARCHAR(45) NOT NULL,
  phonetic TEXT,
  definition TEXT,
  added_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, word)
);

CREATE INDEX idx_ratings_mode_elo ON ratings (mode, elo DESC);
CREATE INDEX idx_matches_player1 ON matches (player1_id, started_at DESC);
CREATE INDEX idx_matches_player2 ON matches (player2_id, started_at DESC);
