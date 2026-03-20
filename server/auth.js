export function requireAuth(req, res, next) {
  if (req.session?.user) return next();

  if (req.xhr || req.headers.accept?.includes('application/json')) {
    return res.status(401).json({ error: 'Not authenticated' });
  }

  res.redirect('/login');
}
