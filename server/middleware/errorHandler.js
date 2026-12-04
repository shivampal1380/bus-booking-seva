export function notFoundHandler(req, res) {
  res.status(404).json({ error: { message: `Cannot ${req.method} ${req.path}` } });
}

export function errorHandler(err, req, res, next) {
  console.error(err);

  if (res.headersSent) return next(err);

  const status = err.type === 'entity.parse.failed'
    ? 400
    : Number.isInteger(err.status)
      ? err.status
      : 500;
  res.status(status).json({
    error: {
      message: status === 500 ? 'Something went wrong on the server.' : err.message,
      ...(status !== 500 && err.details ? { details: err.details } : {}),
    },
  });
}
