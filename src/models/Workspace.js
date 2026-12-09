import mongoose from 'mongoose';

/**
 * One document per user holds the entire in-app workspace blob.
 * Shape mirrors the localStorage schema (parties, ledgerEntries, orders, …)
 * so the frontend can round-trip it as-is with zero translation.
 *
 * We store it as Mixed on purpose — it's a tree of typed arrays owned by the
 * client, atomic replace is the only write pattern, and we never query inside
 * it from the server. Validation and shape checks live in the frontend
 * reducer, which is already battle-tested against real data.
 */
const workspaceSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true, index: true },
    data:   { type: mongoose.Schema.Types.Mixed, default: {} },
    // Monotonic client-side version to help detect lost updates across devices.
    clientRev: { type: Number, default: 0 }
  },
  { timestamps: true, minimize: false }
);

export default mongoose.model('Workspace', workspaceSchema);
