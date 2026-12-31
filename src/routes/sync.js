import { Router } from 'express';
import Workspace from '../models/Workspace.js';
import { requireAuth } from '../middleware/auth.js';
import { backupBeforeSave } from '../utils/backup.js';

const router = Router();
router.use(requireAuth);

// Staff share the owner's workspace document, keyed by the owner's user id.
const scopeId = (user) => user.workspaceOwnerId();

router.get('/', async (req, res, next) => {
  try {
    // A device asking "anything newer than revision N?" gets a tiny answer
    // when there is not.
    const known = /^\d+$/.test(req.query.rev || '') ? Number(req.query.rev) : null;
    if (known !== null && await Workspace.exists({ userId: scopeId(req.user), clientRev: known })) {
      return res.json({ unchanged: true, clientRev: known });
    }
    const ws = await Workspace.findOne({ userId: scopeId(req.user) });
    res.json({
      data: ws?.data || null,
      clientRev: ws?.clientRev || 0,
      updatedAt: ws?.updatedAt || null
    });
  } catch (err) { next(err); }
});

// Optimistic concurrency: a device must say which server revision its copy is
// based on. If the server has moved on, reject with the current copy so the
// device can merge, instead of letting an old copy erase newer entries.
router.put('/', async (req, res, next) => {
  try {
    const { data, baseRev } = req.body || {};
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      return res.status(400).json({ error: 'data must be an object' });
    }
    const userId = scopeId(req.user);
    const conflict = async () => {
      const cur = await Workspace.findOne({ userId });
      return res.status(409).json({
        error: 'Workspace changed on another device. Please refresh.',
        data: cur?.data || null,
        clientRev: cur?.clientRev || 0
      });
    };
    // App versions from before this check send no baseRev and cannot merge.
    if (!Number.isInteger(baseRev) || baseRev < 0) return await conflict();

    const current = await Workspace.findOne({ userId, clientRev: baseRev }).lean();
    if (current) {
      // A failed backup must not stop the shop from saving.
      try { await backupBeforeSave(current, data); }
      catch (err) { console.error('[backup] FAILED:', err); }
    }

    let ws = await Workspace.findOneAndUpdate(
      { userId, clientRev: baseRev },
      { $set: { data }, $inc: { clientRev: 1 } },
      { new: true }
    );
    if (!ws) {
      if (baseRev !== 0 || await Workspace.exists({ userId })) return await conflict();
      try {
        ws = await Workspace.create({ userId, data, clientRev: 1 });
      } catch (err) {
        if (err.code === 11000) return await conflict(); // another device created it first
        throw err;
      }
    }
    res.json({ ok: true, updatedAt: ws.updatedAt, clientRev: ws.clientRev });
  } catch (err) { next(err); }
});

export default router;
