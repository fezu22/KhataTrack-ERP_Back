import { Router } from 'express';
import bcrypt from 'bcryptjs';
import User from '../models/User.js';
import { requireAuth, requireOwner } from '../middleware/auth.js';

const router = Router();
router.use(requireAuth, requireOwner);

const isEmail = (s) => typeof s === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);

// List staff for the current owner.
router.get('/', async (req, res, next) => {
  try {
    const staff = await User.find({ role: 'staff', ownerId: req.user._id }).sort({ createdAt: -1 });
    res.json({ staff: staff.map((s) => s.toPublic()) });
  } catch (err) { next(err); }
});

// Create a staff account. Shares the owner's workspace.
router.post('/', async (req, res, next) => {
  try {
    const { email, password, name = '' } = req.body || {};
    if (!isEmail(email))               return res.status(400).json({ error: 'Valid email required' });
    if (!password || password.length < 6) return res.status(400).json({ error: 'Password min 6 chars' });
    const normalized = email.toLowerCase().trim();
    const exists = await User.findOne({ email: normalized });
    if (exists) return res.status(409).json({ error: 'Email already in use' });
    const passwordHash = await bcrypt.hash(password, 10);
    const staff = await User.create({
      email: normalized,
      passwordHash,
      name: String(name).trim(),
      shopName: req.user.shopName,
      role: 'staff',
      ownerId: req.user._id
    });
    res.json({ staff: staff.toPublic() });
  } catch (err) { next(err); }
});

// Reset a staff password (owner only — staff self-serve is intentionally absent).
router.put('/:id/password', async (req, res, next) => {
  try {
    const { password } = req.body || {};
    if (!password || password.length < 6) return res.status(400).json({ error: 'Password min 6 chars' });
    const staff = await User.findOne({ _id: req.params.id, role: 'staff', ownerId: req.user._id });
    if (!staff) return res.status(404).json({ error: 'Staff not found' });
    staff.passwordHash = await bcrypt.hash(password, 10);
    await staff.save();
    res.json({ ok: true });
  } catch (err) { next(err); }
});

// Remove a staff account.
router.delete('/:id', async (req, res, next) => {
  try {
    const result = await User.deleteOne({ _id: req.params.id, role: 'staff', ownerId: req.user._id });
    if (result.deletedCount === 0) return res.status(404).json({ error: 'Staff not found' });
    res.json({ ok: true });
  } catch (err) { next(err); }
});

export default router;
