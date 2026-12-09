import mongoose from 'mongoose';

const userSchema = new mongoose.Schema(
  {
    email:    { type: String, required: true, unique: true, lowercase: true, trim: true, index: true },
    passwordHash: { type: String, required: true },
    name:     { type: String, default: '' },
    shopName: { type: String, default: 'Iftikhar Textile' },
    // 'owner' = the single business owner seeded at startup.
    // 'staff' = extra accounts the owner provisions in Settings.
    role:     { type: String, enum: ['owner', 'staff'], default: 'owner', index: true },
    // For staff accounts: the owner they belong to. Workspace sync uses
    // (ownerId || _id) so staff see the same data as the owner.
    ownerId:  { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null, index: true }
  },
  { timestamps: true }
);

userSchema.methods.toPublic = function () {
  return {
    id: this._id.toString(),
    email: this.email,
    name: this.name,
    shopName: this.shopName,
    role: this.role,
    ownerId: this.ownerId ? this.ownerId.toString() : null
  };
};

// Which workspace does this user see? Staff share their owner's workspace.
userSchema.methods.workspaceOwnerId = function () {
  return this.ownerId || this._id;
};

export default mongoose.model('User', userSchema);
