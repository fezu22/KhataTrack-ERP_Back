import { Router } from 'express';
import Workspace from '../models/Workspace.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();
router.use(requireAuth);

// Staff share the owner's workspace document, keyed by the owner's user id.
const scopeId = (user) => user.workspaceOwnerId();

router.get('/', async (req, res, next) => {
  try {
    const ws = await Workspace.findOne({ userId: scopeId(req.user) });
    res.json({
      data: ws?.data || null,
      clientRev: ws?.clientRev || 0,
      updatedAt: ws?.updatedAt || null
    });
  } catch (err) { next(err); }
});

router.put('/', async (req, res, next) => {
  try {
    const { data, clientRev } = req.body || {};
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      return res.status(400).json({ error: 'data must be an object' });
    }
    const ws = await Workspace.findOneAndUpdate(
      { userId: scopeId(req.user) },
      { $set: { data, clientRev: Number.isFinite(clientRev) ? clientRev : 0 } },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );
    res.json({ ok: true, updatedAt: ws.updatedAt, clientRev: ws.clientRev });
  } catch (err) { next(err); }
});

export default router;
