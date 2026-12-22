-- The website's feedback form (spec 074). Run once on the D1 database bound to the Pages project as FEEDBACK.
CREATE TABLE IF NOT EXISTS feedback (
  id INTEGER PRIMARY KEY,
  at INTEGER NOT NULL, -- Unix seconds
  kind TEXT NOT NULL,
  message TEXT NOT NULL,
  contact TEXT NOT NULL,
  version TEXT NOT NULL,
  platform TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS feedback_at ON feedback (at);
