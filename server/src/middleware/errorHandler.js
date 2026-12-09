/* Requirement 13: one place that turns every failure into a predictable JSON
   shape, so the React app never has to guess.

   Always: { error: { message, code } } */

class ApiError extends Error {
  constructor(status, message, code = 'ERROR', details) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

function notFound(req, _res, next) {
  next(new ApiError(404, `No route for ${req.method} ${req.originalUrl}`, 'NOT_FOUND'));
}

// Express knows this is the error handler because it takes FOUR arguments.
// Remove `next` and it silently becomes ordinary middleware that never runs.
function errorHandler(err, _req, res, _next) {
  let { status = 500, message, code = 'ERROR', details } = err;

  // Mongoose: schema validation failed
  if (err.name === 'ValidationError') {
    status = 400;
    code = 'VALIDATION_FAILED';
    details = Object.values(err.errors).map((e) => e.message);
    message = details[0] || 'Some fields are invalid.';
  }

  // Mongoose: unique index rejected a duplicate — requirement 13
  if (err.code === 11000) {
    status = 409;
    code = 'EMAIL_TAKEN';
    message = 'An account with that email already exists.';
  }

  // A malformed ObjectId in the URL
  if (err.name === 'CastError') {
    status = 400;
    code = 'BAD_ID';
    message = 'That id is not valid.';
  }

  if (status >= 500) console.error('[server error]', err);

  res.status(status).json({ error: { message: message || 'Something went wrong.', code, details } });
}

module.exports = { ApiError, notFound, errorHandler };
