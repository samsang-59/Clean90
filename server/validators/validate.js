// Shared validation middleware — runs a Zod schema against req.body before
// the request reaches any controller. Keeps routers declarative and
// controllers free of parsing concerns.
export const validate = (schema) => (req, res, next) => {
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res
      .status(400)
      .json({ error: 'Invalid input', details: parsed.error.flatten().fieldErrors });
  }
  req.validated = parsed.data;
  next();
};

// Same idea, for query-string input (?page=&size=...), which always arrives
// as strings — schemas using it should z.coerce numeric/boolean fields.
export const validateQuery = (schema) => (req, res, next) => {
  const parsed = schema.safeParse(req.query);
  if (!parsed.success) {
    return res
      .status(400)
      .json({ error: 'Invalid input', details: parsed.error.flatten().fieldErrors });
  }
  req.validatedQuery = parsed.data;
  next();
};
