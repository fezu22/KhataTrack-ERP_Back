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
    data:    mongoose.Schema.Types.Mixed
  },
  { timestamps: { createdAt: true, updatedAt: false }, minimize: false }
);
backupSchema.index({ userId: 1, kind: 1, slot: 1 }, { unique: true });

export default mongoose.model('Backup', backupSchema);
