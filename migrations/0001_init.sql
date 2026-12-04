CREATE TABLE IF NOT EXISTS rate_limits (id INTEGER PRIMARY KEY AUTOINCREMENT, bucket TEXT NOT NULL, window_start INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS idx_rate_limits_bucket_window ON rate_limits(bucket, window_start);
