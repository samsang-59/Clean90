// validate() — turns a Zod schema into Express middleware. Pure plumbing.
//
// Mounted in front of a route so the controller only ever sees input whose
// SHAPE is already guaranteed (Doc 02: "nothing malformed gets past the edge").
// On success the parsed value REPLACES the raw one, so the controller reads the
// coerced/stripped version rather than whatever the client actually sent.

/**
 * @param {import('zod').ZodTypeAny} schema
 * @param {'body'|'query'|'params'} source - which part of the request to check
 */
export function validate(schema, source = 'body') {
  return (req, res, next) => {
    const result = schema.safeParse(req[source]);

    if (!result.success) {
      return res.status(400).json({
        error: 'invalid request',
        code: 'VALIDATION_ERROR',
        details: result.error.issues.map((i) => ({
          path: i.path.join('.'),
          message: i.message,
        })),
      });
    }

    req[source] = result.data;
    next();
  };
}
