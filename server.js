import 'dotenv/config';
import express from 'express';
import session from 'express-session';
import connectPgSimple from 'connect-pg-simple';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { pool } from './server/db.js';
import { requireAuth } from './server/auth.js';
import authRoutes from './server/auth-routes.js';
import adminRoutes from './server/admin-routes.js';
import { migrate } from './server/migrate.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = process.env.PORT || 3100;
const isProd = process.env.NODE_ENV === 'production';

app.set('trust proxy', 1);
app.use(express.json());

// Sessions (PostgreSQL-backed)
const PgSession = connectPgSimple(session);
app.use(session({
  store: new PgSession({ pool, tableName: 'session' }),
  secret: process.env.SESSION_SECRET || 'dev-secret-change-me',
  resave: false,
  saveUninitialized: false,
  cookie: {
    secure: isProd,
    httpOnly: true,
    maxAge: 30 * 24 * 60 * 60 * 1000,
    sameSite: 'lax',
  },
}));

// --- Unprotected routes ---
app.use('/api/auth', authRoutes);
app.get('/login', (_req, res) => res.sendFile(join(__dirname, 'server', 'login.html')));

// --- Auth wall (admin only) ---
app.use(requireAuth);

// --- Admin API ---
app.use('/api/users', adminRoutes);

// --- Service settings API ---
app.get('/api/services', async (_req, res) => {
  try {
    const { rows } = await pool.query(
      'SELECT service_name, auth_enabled, updated_at FROM service_settings ORDER BY service_name'
    );
    res.json({ services: rows });
  } catch (err) {
    console.error('Service settings error:', err);
    res.status(500).json({ error: 'Failed to load service settings' });
  }
});

app.patch('/api/services/:name', async (req, res) => {
  const { name } = req.params;
  const { auth_enabled } = req.body;

  if (typeof auth_enabled !== 'boolean') {
    return res.status(400).json({ error: 'auth_enabled must be a boolean' });
  }

  try {
    const { rows } = await pool.query(
      `UPDATE service_settings SET auth_enabled = $1, updated_at = NOW()
       WHERE service_name = $2 RETURNING *`,
      [auth_enabled, name]
    );
    if (!rows.length) return res.status(404).json({ error: 'Service not found' });
    res.json({ service: rows[0] });
  } catch (err) {
    console.error('Update service error:', err);
    res.status(500).json({ error: 'Failed to update service' });
  }
});

// --- Activity log API ---
app.get('/api/activity', async (_req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT id, user_id, username, display_name, action, service, ip_address, created_at
       FROM activity_log ORDER BY created_at DESC LIMIT 200`
    );
    res.json({ activity: rows });
  } catch (err) {
    console.error('Activity log error:', err);
    res.status(500).json({ error: 'Failed to load activity' });
  }
});

// --- Static files ---
app.use(express.static(join(__dirname, 'public')));

// SPA fallback
app.get('/{*splat}', (_req, res) => res.sendFile(join(__dirname, 'public', 'index.html')));

// Start
async function start() {
  await migrate();
  app.listen(PORT, () => console.log(`SES Admin → http://localhost:${PORT}`));
}

start().catch((err) => {
  console.error('Failed to start:', err);
  process.exit(1);
});
