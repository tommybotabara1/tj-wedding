-- Light the Lanterns: which square of the guest's card an upload is for, and
-- when its original finished landing (what the leaderboard ranks by).
ALTER TABLE entries ADD COLUMN square INTEGER;
ALTER TABLE entries ADD COLUMN done_at INTEGER;

-- Holds every column the leaderboard reads, so a poll never touches the table.
CREATE INDEX entries_lanterns ON entries (practice, done_at, id, device, guest, square)
  WHERE square IS NOT NULL AND done_at IS NOT NULL AND removed_at IS NULL;
