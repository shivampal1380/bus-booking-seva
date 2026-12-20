import { readToken, requestToken } from '../auth.js';

export function attachUser(req, _res, next) {
  req.user = readToken(requestToken(req));
  next();
}

export function requireAuth(req, res, next) {
  if (!req.user) {
    return res.status(401).json({ error: { message: 'Please log in to continue.' } });
  }
  next();
}

export function requireAdmin(req, res, next) {
  if (!req.user) {
    return res.status(401).json({ error: { message: 'Please log in to continue.' } });
  }
  if (req.user.role !== 'admin') {
    return res.status(403).json({ error: { message: 'Administrator access is required for this action.' } });
  }
  next();
}
