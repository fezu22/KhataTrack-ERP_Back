import mongoose from 'mongoose';

// Copies of the workspace taken just before a save replaced it.
const backupSchema = new mongoose.Schema(
  {
    userId:  { type: mongoose.Schema.Types.ObjectId, required: true },
    kind:    { type: String, enum: ['day', 'hour', 'delete', 'restore'], required: true },
    slot:    { type: String, required: true },
    rev:     Number,
    savedAt: Date, // when this state had been saved
    entries: Number,
    parties: Number,
    gz:      Buffer // gzipped JSON of the workspace, see utils/backup.js
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);
backupSchema.index({ userId: 1, kind: 1, slot: 1 }, { unique: true });
// For pruning and listing without sorting whole copies in memory.
backupSchema.index({ userId: 1, kind: 1, createdAt: -1, _id: -1 });
backupSchema.index({ userId: 1, createdAt: -1, _id: -1 });

export default mongoose.model('Backup', backupSchema);
