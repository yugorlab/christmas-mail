CREATE TABLE IF NOT EXISTS rate_limits (
    ip_hash TEXT PRIMARY KEY,

    window_start INTEGER NOT NULL,

    request_count INTEGER NOT NULL DEFAULT 1
        CHECK (request_count >= 1)
);

CREATE INDEX IF NOT EXISTS idx_rate_limits_window
ON rate_limits (window_start);
