CREATE TABLE IF NOT EXISTS letters (
    id TEXT PRIMARY KEY,

    nickname TEXT,

    message TEXT NOT NULL
        CHECK (
            length(trim(message)) BETWEEN 1 AND 600
        ),

    is_anonymous INTEGER NOT NULL DEFAULT 0
        CHECK (is_anonymous IN (0, 1)),

    status TEXT NOT NULL DEFAULT 'pending'
        CHECK (
            status IN ('pending', 'approved', 'rejected')
        ),

    created_at TEXT NOT NULL
        DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),

    CHECK (
        nickname IS NULL OR length(nickname) <= 40
    ),

    CHECK (
        is_anonymous = 0 OR nickname IS NULL
    )
);

CREATE INDEX IF NOT EXISTS idx_letters_status_created
ON letters (status, created_at DESC);
