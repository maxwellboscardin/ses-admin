import { pool } from './db.js';

export async function migrate() {
  // Add password_plain column if it doesn't exist
  await pool.query(`
    ALTER TABLE users ADD COLUMN IF NOT EXISTS password_plain TEXT
  `);

  // Backfill plaintext for users still on the temp password
  await pool.query(`
    UPDATE users SET password_plain = 'changeme123'
    WHERE must_change_password = true AND password_plain IS NULL
  `);

  // Add allowed_services column (null = all services allowed)
  await pool.query(`
    ALTER TABLE users ADD COLUMN IF NOT EXISTS allowed_services TEXT[]
  `);

  // Create activity_log table
  await pool.query(`
    CREATE TABLE IF NOT EXISTS activity_log (
      id SERIAL PRIMARY KEY,
      user_id INTEGER,
      username TEXT,
      display_name TEXT,
      action TEXT NOT NULL,
      service TEXT NOT NULL,
      ip_address TEXT,
      created_at TIMESTAMPTZ DEFAULT NOW()
    )
  `);
  await pool.query(`
    CREATE INDEX IF NOT EXISTS idx_activity_log_created ON activity_log (created_at DESC)
  `);

  // Ensure session table exists
  await pool.query(`
    CREATE TABLE IF NOT EXISTS session (
      sid VARCHAR NOT NULL PRIMARY KEY,
      sess JSON NOT NULL,
      expire TIMESTAMPTZ NOT NULL
    )
  `);
  await pool.query(`
    CREATE INDEX IF NOT EXISTS idx_session_expire ON session (expire)
  `);

  console.log('Migration complete');
}
