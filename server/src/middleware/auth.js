/* Requirement 7 (authentication) and 8 (authorization).

   The difference, which is the thing to be able to say out loud:
     authenticate  — WHO are you?   (is this token real and unexpired?)
     authorize     — are you ALLOWED? (does your role match this route?)
   They are separate because every protected route needs the first, and only
   some need the second. */

const { verifyToken } = require('../utils/token');
const User = require('../models/User');
const { ApiError } = require('./errorHandler');

/** Requirement 7: verify the JWT and attach the user to the request. */
async function authenticate(req, _res, next) {
  try {
    // The standard is: Authorization: Bearer <token>
    const header = req.headers.authorization || '';
    const [scheme, token] = header.split(' ');

    if (scheme !== 'Bearer' || !token) {
      throw new ApiError(401, 'Missing token. Send "Authorization: Bearer <token>".', 'NO_TOKEN');
    }

    let payload;
    try {
      payload = verifyToken(token);
    } catch (err) {
      // Requirement 13: expired tokens get their own code so the React app
      // can tell "log in again" apart from "you are not allowed".
      if (err.name === 'TokenExpiredError') {
        throw new ApiError(401, 'Your session has expired. Please sign in again.', 'TOKEN_EXPIRED');
      }
      throw new ApiError(401, 'Invalid token.', 'TOKEN_INVALID');
    }

    /* Re-read the user on every request rather than trusting the token alone.
       A token stays valid until it expires, so without this check a doctor
       who was suspended one minute ago would keep working for the next hour. */
    const user = await User.findById(payload.sub);
    if (!user) throw new ApiError(401, 'Account no longer exists.', 'USER_GONE');
    if (!user.emailVerified && !user.phoneVerified) {
      throw new ApiError(403, 'Verify your email address or phone number before using this account.', 'CONTACT_NOT_VERIFIED');
    }
    if (user.status !== 'active') {
      throw new ApiError(403, 'This account is not active.', 'ACCOUNT_NOT_ACTIVE');
    }

    /* Guard against a stale role: if an admin changed someone's role, the old
       token still claims the old one. The database is the source of truth. */
    if (user.role !== payload.role) {
      throw new ApiError(401, 'Your access level changed. Please sign in again.', 'ROLE_CHANGED');
    }

    req.user = user;
    req.token = payload;
    next();
  } catch (err) {
    next(err);
  }
}

/** Requirement 8 + 11: only these roles may continue.
 *  Used as authorize('doctor') or authorize('doctor', 'receptionist'). */
function authorize(...allowedRoles) {
  return (req, _res, next) => {
    if (!req.user) {
      return next(new ApiError(500, 'authorize() used before authenticate().', 'MIDDLEWARE_ORDER'));
    }
    if (!allowedRoles.includes(req.user.role)) {
      /* 403, not 401. 401 means "I do not know who you are"; 403 means
         "I know exactly who you are, and you still may not do this". */
      return next(new ApiError(
        403,
        `This area is for ${allowedRoles.join(' or ')} accounts. You are signed in as a ${req.user.role}.`,
        'WRONG_ROLE'
      ));
    }
    next();
  };
}

module.exports = { authenticate, authorize };
