-- D1 Database Schema for GPS Calculator Sharing
-- This schema stores shared GPS calculations with expiration

CREATE TABLE calculations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    share_id TEXT UNIQUE NOT NULL,
    data TEXT NOT NULL,
    expires_at INTEGER NOT NULL,
    created_at INTEGER NOT NULL
);

-- Indexes for efficient queries
CREATE INDEX idx_share_id ON calculations(share_id);
CREATE INDEX idx_expires_at ON calculations(expires_at);

-- Optional: Create a view for active (non-expired) calculations
CREATE VIEW active_calculations AS
SELECT * FROM calculations 
WHERE expires_at > (strftime('%s', 'now') * 1000);
