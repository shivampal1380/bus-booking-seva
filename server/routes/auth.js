import { Router } from 'express';
import { authenticate, clearCookieHeader, createToken, cookieHeader } from '../auth.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

router.post('/login', async (req, res, next) => {
  try {
    const { username, password } = req.body || {};
    const user = await authenticate(username, password);
    if (!user) {
      return res.status(401).json({ error: { message: 'Invalid username or password.' } });
    }
    res.setHeader('Set-Cookie', cookieHeader(createToken(user)));
    res.json({ user });
  } catch (err) {
    next(err);
  }
});

router.post('/logout', (_req, res) => {
  res.setHeader('Set-Cookie', clearCookieHeader());
  res.json({ ok: true });
});

router.get('/me', requireAuth, (req, res) => {
  res.json({ user: req.user });
});

export default router;
