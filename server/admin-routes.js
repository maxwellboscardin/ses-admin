import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { pool } from './db.js';

const router = Router();

// All available services
const ALL_SERVICES = [
  'marketing-hq',
  'presentations',
  'qubie-research',
  'handbook',
  'campaigns',
  'website',
  'admin',
];

// GET /api/users — list all users
router.get('/', async (_req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT id, username, display_name, role, team_group,
              password_plain, must_change_password, allowed_services, created_at
       FROM users ORDER BY created_at`
    );
    res.json({ users: rows, services: ALL_SERVICES });
  } catch (err) {
    console.error('List users error:', err);
    res.status(500).json({ error: 'Failed to list users' });
  }
});

// POST /api/users — create user
router.post('/', async (req, res) => {
  const { username, display_name, password, role, team_group } = req.body;
  if (!username || !display_name || !password) {
    return res.status(400).json({ error: 'Username, display name, and password are required' });
  }

  try {
    const hash = await bcrypt.hash(password, 10);
    const { rows } = await pool.query(
      `INSERT INTO users (username, display_name, password_hash, password_plain, role, team_group, must_change_password)
       VALUES ($1, $2, $3, $4, $5, $6, false)
       RETURNING id, username, display_name, role, team_group, password_plain, must_change_password, allowed_services, created_at`,
      [username.toLowerCase().trim(), display_name, hash, password, role || 'user', team_group || null]
    );
    res.json({ user: rows[0] });
  } catch (err) {
    if (err.code === '23505') {
      return res.status(409).json({ error: 'Username already exists' });
    }
    console.error('Create user error:', err);
    res.status(500).json({ error: 'Failed to create user' });
  }
});

// PATCH /api/users/:id — update user fields
router.patch('/:id', async (req, res) => {
  const { id } = req.params;
  const allowed = ['display_name', 'role', 'team_group'];
  const updates = [];
  const values = [];
  let i = 1;

  for (const key of allowed) {
    if (req.body[key] !== undefined) {
      updates.push(`${key} = $${i}`);
      values.push(req.body[key] || null);
      i++;
    }
  }

  if (!updates.length) return res.status(400).json({ error: 'No fields to update' });

  try {
    values.push(id);
    const { rows } = await pool.query(
      `UPDATE users SET ${updates.join(', ')} WHERE id = $${i}
       RETURNING id, username, display_name, role, team_group, password_plain, must_change_password, allowed_services, created_at`,
      values
    );
    if (!rows.length) return res.status(404).json({ error: 'User not found' });
    res.json({ user: rows[0] });
  } catch (err) {
    console.error('Update user error:', err);
    res.status(500).json({ error: 'Failed to update user' });
  }
});

// POST /api/users/:id/password — set password (stores both hash + plaintext)
router.post('/:id/password', async (req, res) => {
  const { id } = req.params;
  const { password } = req.body;
  if (!password) return res.status(400).json({ error: 'Password required' });

  try {
    const hash = await bcrypt.hash(password, 10);
    const { rows } = await pool.query(
      'UPDATE users SET password_hash = $1, password_plain = $2, must_change_password = false WHERE id = $3 RETURNING id',
      [hash, password, id]
    );
    if (!rows.length) return res.status(404).json({ error: 'User not found' });
    res.json({ ok: true });
  } catch (err) {
    console.error('Reset password error:', err);
    res.status(500).json({ error: 'Failed to reset password' });
  }
});

// PATCH /api/users/:id/services — toggle a service in allowed_services
router.patch('/:id/services', async (req, res) => {
  const { id } = req.params;
  const { service, enabled } = req.body;

  if (!ALL_SERVICES.includes(service)) {
    return res.status(400).json({ error: 'Invalid service' });
  }

  try {
    // Get current allowed_services
    const { rows: current } = await pool.query(
      'SELECT allowed_services FROM users WHERE id = $1',
      [id]
    );
    if (!current.length) return res.status(404).json({ error: 'User not found' });

    let services = current[0].allowed_services;

    if (enabled) {
      // Add service (or set to null if all enabled)
      if (services === null) {
        // Already has access to all — no change needed
        return res.json({ allowed_services: null });
      }
      services = [...new Set([...services, service])];
      // If all services are now enabled, set to null (= unrestricted)
      if (ALL_SERVICES.every((s) => services.includes(s))) {
        services = null;
      }
    } else {
      // Remove service
      if (services === null) {
        // Had access to all — now restrict to all-except-this
        services = ALL_SERVICES.filter((s) => s !== service);
      } else {
        services = services.filter((s) => s !== service);
      }
    }

    await pool.query(
      'UPDATE users SET allowed_services = $1 WHERE id = $2',
      [services, id]
    );
    res.json({ allowed_services: services });
  } catch (err) {
    console.error('Toggle service error:', err);
    res.status(500).json({ error: 'Failed to toggle service' });
  }
});

// DELETE /api/users/:id — delete user
router.delete('/:id', async (req, res) => {
  const { id } = req.params;

  if (parseInt(id) === req.session.user.id) {
    return res.status(400).json({ error: "Can't delete yourself" });
  }

  try {
    const { rows } = await pool.query('DELETE FROM users WHERE id = $1 RETURNING id', [id]);
    if (!rows.length) return res.status(404).json({ error: 'User not found' });
    res.json({ ok: true });
  } catch (err) {
    console.error('Delete user error:', err);
    res.status(500).json({ error: 'Failed to delete user' });
  }
});

export default router;
