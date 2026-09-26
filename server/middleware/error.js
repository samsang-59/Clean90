// Central error handler — the LAST middleware mounted (Doc 09 Phase 0).
//
// Services return result objects rather than throwing (Doc 07 §2), so anything
// reaching here is an *unexpected* failure: a bug, or the database being down.
// Handled business outcomes never arrive here.

// 404 for a path no router claimed. Mounted after all routers, before this handler.
export function notFound(req, res) {
  res.status(404).json({ error: `no route for ${req.method} ${req.originalUrl}`, code: 'NOT_FOUND' });
}

// Express identifies an error handler by its FOUR parameters. Dropping `next`
// turns it into ordinary middleware that never sees errors — keep all four even
// though `next` is unused.
// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, next) {
  // Zod validation failures surface as 400 with per-field detail.
  if (err?.name === 'ZodError') {
    return res.status(400).json({
      error: 'invalid request',
      code: 'VALIDATION_ERROR',
      details: err.issues?.map((i) => ({ path: i.path.join('.'), message: i.message })),
    });
  }

  console.error('[error]', err?.stack || err);

  // The message may quote SQL or internal state, so it is logged, not returned.
  res.status(err?.status || 500).json({
    error: 'internal server error',
    code: err?.code || 'INTERNAL_ERROR',
  });
}
