function validate(schema, source = 'body') {
  return (req, res, next) => {
    const result = schema.safeParse(req[source]);
    if (!result.success) {
      const issues = result.error.issues.map((issue) => ({
        path: issue.path.join('.'),
        message: issue.message,
      }));
      return res.status(400).json({
        error: issues[0]?.message || 'Validation failed',
        details: issues,
      });
    }
    req[source] = result.data;
    next();
  };
}

module.exports = { validate };
