import bcrypt from 'bcryptjs';
import User from '../models/User.js';

/**
 * Ensure exactly ONE owner exists.
 *
 * We find by `role: 'owner'` (not by email) so a change in OWNER_EMAIL
 * renames the existing owner instead of creating a duplicate — this keeps
 * the single workspace document attached to the same owner id and avoids
 * stranding the old client's data.
 *
 * All owner fields (email, name, shop, password) are refreshed from env
 * on every start, so editing `.env` + restart is enough to update them.
 */
export async function seedOwner() {
  const email    = (process.env.OWNER_EMAIL    || 'owner@example.com').toLowerCase().trim();
  const password =  process.env.OWNER_PASSWORD || 'change-me';
  const name     =  process.env.OWNER_NAME     || 'Owner';
  const shopName =  process.env.OWNER_SHOP     || 'My Shop';

  let owner = await User.findOne({ role: 'owner' });
  // A host set up without these must not reset the real login to the defaults.
  if (owner && (!process.env.OWNER_EMAIL || !process.env.OWNER_PASSWORD)) {
    console.warn('[seed] OWNER_EMAIL / OWNER_PASSWORD not set: owner left unchanged');
    return;
  }
  const passwordHash = await bcrypt.hash(password, 10);

  if (owner) {
    const oldEmail = owner.email;
    // If the new email is already taken by someone else (e.g. an old staff
    // row), remove that row first — the owner email must win.
    if (oldEmail !== email) {
      await User.deleteOne({ email, _id: { $ne: owner._id } });
    }
    owner.email        = email;
    owner.passwordHash = passwordHash;
    owner.name         = name;
    owner.shopName     = shopName;
    owner.role         = 'owner';
    owner.ownerId      = null;
    await owner.save();
    if (oldEmail !== email) console.log(`[seed] owner email changed: ${oldEmail} -> ${email}`);
    else                    console.log(`[seed] owner refreshed: ${email}`);
  } else {
    // First boot: fresh owner.
    await User.create({ email, passwordHash, name, shopName, role: 'owner', ownerId: null });
    console.log(`[seed] owner created: ${email}`);
  }
}
