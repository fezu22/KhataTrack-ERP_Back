import jwt from 'jsonwebtoken';
import User from '../models/User.js';

const { JWT_SECRET } = process.env;
if (!JWT_SECRET) {
  console.error('[fatal] JWT_SECRET missing in .env');
  process.exit(1);
}

export const signToken = (user) =>
  jwt.sign({ sub: user._id.toString(), email: user.email }, JWT_SECRET, { expiresIn: '30d' });

export const requireAuth = async (req, res, next) => {
  const header = req.get('authorization') || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return res.status(401).json({ error: 'Missing token' });
  let payload;
  try { payload = jwt.verify(token, JWT_SECRET); }
  catch { return res.status(401).json({ error: 'Invalid token' }); }
  try {
    const user = await User.findById(payload.sub);
    if (!user) return res.status(401).json({ error: 'User gone' });
    req.user = user;
    next();
  } catch (err) {
    // The database is unreachable: that is not a bad login. The app retries.
    console.error('[auth] user lookup failed:', err.message);
    return res.status(503).json({ error: 'Database not reachable, please try again' });
  }
};

export const requireOwner = (req, res, next) => {
  if (!req.user || req.user.role !== 'owner') {
    return res.status(403).json({ error: 'Owner only' });
  }
  next();
};
