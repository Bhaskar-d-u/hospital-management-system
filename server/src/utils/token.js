/* JWT creation and verification, kept in one place so the payload shape and
   the secret are defined exactly once. */

const jwt = require('jsonwebtoken');

/* A JWT is three base64url parts joined by dots: header.payload.signature.
   The payload is ENCODED, NOT ENCRYPTED — anyone can read it at jwt.io.
   So: never put a password or anything private in it.
   What stops tampering is the signature: change one character of the payload
   and the signature no longer matches the secret, and verify() throws. */
function signToken(user) {
  return jwt.sign(
    {
      sub: user._id.toString(), // "subject" — whose token this is
      role: user.role,          // lets authorize() work without a DB hit
      name: user.name,
    },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || '1h' }
  );
}

/* Throws on a bad signature (TokenError) or an expired token
   (TokenExpiredError). The caller turns those into 401s. */
function verifyToken(token) {
  return jwt.verify(token, process.env.JWT_SECRET);
}

module.exports = { signToken, verifyToken };
