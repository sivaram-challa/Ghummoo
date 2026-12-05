const { User } = require('../models');

// Ends every existing session for one account by moving its token version forward. New tokens
// are signed with the new version; tokens already handed out carry the old one and are rejected.
async function bumpTokenVersion(userId) {
  await User.updateOne({ _id: userId }, { $inc: { tokenVersion: 1 } });
}

module.exports = { bumpTokenVersion };
