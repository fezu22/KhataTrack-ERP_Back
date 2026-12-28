import { Router } from 'express';
import mongoose from 'mongoose';
import Backup from '../models/Backup.js';
import { unpackBackup } from '../utils/backup.js';
import { requireAuth, requireOwner } from '../middleware/auth.js';

const router = Router();
router.use(requireAuth, requireOwner);

router.get('/', async (req, res, next) => {
  try {
    const backups = await Backup.find({ userId: req.user._id }).select('-gz -userId').sort({ createdAt: -1, _id: -1 }).lean();
    res.json({ backups: backups.map(({ _id, ...b }) => ({ id: _id, ...b })) });
  } catch (err) { next(err); }
});

router.get('/:id', async (req, res, next) => {
  try {
    const backup = mongoose.isValidObjectId(req.params.id)
      && await Backup.findOne({ _id: req.params.id, userId: req.user._id });
    if (!backup) return res.status(404).json({ error: 'Backup not found' });
    res.json({ data: unpackBackup(backup), savedAt: backup.savedAt });
  } catch (err) { next(err); }
});

export default router;
