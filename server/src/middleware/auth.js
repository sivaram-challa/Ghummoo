const jwt = require('jsonwebtoken');
const User = require('../models/User');

function readToken(req) {
  if (req.cookies && req.cookies.token) return req.cookies.token;
  const h = req.headers.authorization;
  if (h && h.startsWith('Bearer ')) return h.slice(7);
  return null;
}

async function resolveUser(req) {
  const token = readToken(req);
  if (!token) return null;
  try {
    // Pin the algorithm so a token cannot choose one (none/HS variants) by its header.
    const decoded = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] });
    const user = await User.findById(decoded.id).lean();
    if (!user) return null;
    // Tokens issued before tokenVersion existed have no `v` and count as version 0, so a deploy
    // does not sign anyone out. Bumping the user's version rejects every older token.
    if ((decoded.v ?? 0) !== (user.tokenVersion ?? 0)) return null;
    return user;
  } catch {
    return null;
  }
}

const verifyToken = async (req, res, next) => {
  const user = await resolveUser(req);
  if (!user) return res.status(401).json({ success: false, message: 'Please log in to continue' });
  req.user = user;
  return next();
};

// Attaches req.user when a valid token is present, but never blocks.
const optionalAuth = async (req, res, next) => {
  req.user = await resolveUser(req);
  next();
};

module.exports = { verifyToken, optionalAuth };
