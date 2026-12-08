-- One STRSeal (DocuSeal) cookie jar per Gateway member. The Gateway never
-- passes browser cookies to an app, so the Worker keeps them here.
CREATE TABLE IF NOT EXISTS cookie_jar (
  user_id TEXT PRIMARY KEY NOT NULL,
  cookies TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);
