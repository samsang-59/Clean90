// Central error handler — Phase 1. Express error middleware (4 args).
// Serializes Error.status/.code to JSON; the frontend reads .code.
export function errorHandler(err, req, res, next) { // eslint-disable-line no-unused-vars
  console.error('[error]', err.message);
  res.status(err.status || 500).json({
    error: err.message || 'Internal server error',
    code: err.code || undefined,
  });
}
