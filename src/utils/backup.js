import { gzipSync, gunzipSync } from 'node:zlib';
import Backup from '../models/Backup.js';

// How many copies of each kind to keep. By count, not age: a shop that is
// closed for a month must not lose its backups.
const KEEP = { day: 30, hour: 48, delete: 50, restore: 10 };

export const unpackBackup = (backup) => JSON.parse(gunzipSync(backup.gz).toString('utf8'));

// 'YYYY-MM-DDTHH' in Pakistan (UTC+5, no daylight saving).
const pakistanHour = (now) => new Date(now.getTime() + 5 * 3600 * 1000).toISOString().slice(0, 13);

const LISTS = ['parties', 'ledgerEntries', 'orders', 'weeklyCheques'];
const removesRecords = (from, to) => LISTS.some((name) => {
  const ids = new Set((to?.[name] || []).map((x) => x?.id));
  return (from?.[name] || []).some((x) => !ids.has(x?.id));
});

export async function storeBackup(ws, kind, slot) {
  if (await Backup.exists({ userId: ws.userId, kind, slot })) return;
  try {
    const res = await Backup.updateOne(
      { userId: ws.userId, kind, slot },
      { $setOnInsert: {
        rev: ws.clientRev,
        savedAt: ws.updatedAt,
        entries: ws.data?.ledgerEntries?.length || 0,
        parties: ws.data?.parties?.length || 0,
        gz: gzipSync(JSON.stringify(ws.data))
      } },
      { upsert: true }
    );
    if (!res.upsertedCount) return;
  } catch (err) {
    if (err.code === 11000) return; // a simultaneous save stored the same copy
    throw err;
  }
  try {
    const old = await Backup.find({ userId: ws.userId, kind }).sort({ createdAt: -1, _id: -1 }).skip(KEEP[kind]).select('_id').lean();
    if (old.length) await Backup.deleteMany({ _id: { $in: old.map((b) => b._id) } });
  } catch (err) { console.error('[backup] could not remove old copies:', err); }
}

/** Keep the copy that a save is about to replace. `ws` is the stored one. */
export async function backupBeforeSave(ws, nextData, now = new Date()) {
  const hour = pakistanHour(now);
  await storeBackup(ws, 'day', hour.slice(0, 10));
  await storeBackup(ws, 'hour', hour);
  if (removesRecords(ws.data, nextData)) await storeBackup(ws, 'delete', `rev-${ws.clientRev}`);
}
