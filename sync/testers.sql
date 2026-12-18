-- Test families (issue #503), in loopy-grownups (EU). A device in a family listed here never gets the "Sign in with
-- Google" card. The owner adds and removes rows by hand in the D1 Console (tools/test-family.mjs prints the INSERT).
-- f: the family id (32 hex, from the family code; never the code). n: a name, so the owner knows who it is.
-- a: added, s: last seen (set at most once a day by a sync), e: expires, or NULL for never (all in milliseconds).
-- Deleting the family copy deletes its row; the nightly job deletes rows past e. Only IF NOT EXISTS, so it runs every deploy.
CREATE TABLE IF NOT EXISTS testers (f TEXT PRIMARY KEY, n TEXT NOT NULL, a INTEGER NOT NULL, s INTEGER, e INTEGER);
