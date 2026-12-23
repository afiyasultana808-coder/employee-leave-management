function errorHandler(error, req, res, next) {
  if (res.headersSent) {
    return next(error);
  }

  console.error(error);

  const statusCode = Number.isInteger(error.status) && error.status >= 400 && error.status < 500
    ? error.status
    : 500;
  const message = statusCode < 500
    ? error.message
    : 'An unexpected server error occurred.';

  res.status(statusCode).json({ error: message });
}

module.exports = errorHandler;
