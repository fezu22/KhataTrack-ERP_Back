// List:    node scripts/restore-backup.js
// Restore: node scripts/restore-backup.js <backupId> --yes
// The current workspace is backed up first, so a restore can be undone.
import 'dotenv/config';
import mongoose from 'mongoose';
import Backup from '../src/models/Backup.js';
import Workspace from '../src/models/Workspace.js';
import { storeBackup, unpackBackup } from '../src/utils/backup.js';

const [id, confirm] = process.argv.slice(2);
await mongoose.connect(process.env.MONGODB_URI);
try {
  if (!id) {
    const list = await Backup.find().select('-gz').sort({ _id: -1 }).lean();
    list.forEach((b) => console.log(String(b._id), b.kind.padEnd(7), b.slot.padEnd(14), `${b.entries} entries, ${b.parties} parties`));
  } else {
    const backup = await Backup.findById(id);
    if (!backup) throw new Error('Backup not found');
    const ws = await Workspace.findOne({ userId: backup.userId });
    if (!ws) throw new Error('Workspace not found');
    console.log(`Now ${ws.data?.ledgerEntries?.length} entries -> backup ${backup.entries} entries (${backup.kind} ${backup.slot})`);
    if (confirm !== '--yes') console.log('Nothing changed. Add --yes to restore.');
    else {
      await storeBackup(ws, 'restore', `rev-${ws.clientRev}`);
      // A new revision, so open devices take the restored copy.
      const done = await Workspace.updateOne({ _id: ws._id, clientRev: ws.clientRev }, { $set: { data: unpackBackup(backup) }, $inc: { clientRev: 1 } });
      if (!done.modifiedCount) throw new Error('Someone saved at the same moment. Nothing changed; run again.');
      console.log('Restored.');
    }
  }
} catch (err) {
  console.error(err.message);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
