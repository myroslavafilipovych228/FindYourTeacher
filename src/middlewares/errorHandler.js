class AppError extends Error {
  constructor(status, message, details = null) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

function notFoundHandler(req, res, next) {
  next(new AppError(404, `Route ${req.method} ${req.originalUrl} not found`));
}

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  const status = err.status || 500;
  if (status >= 500) {
    console.error(err);
  }
  const payload = {
    error: err.message || 'Internal Server Error',
  };
  if (err.details) {
    payload.details = err.details;
  }
  res.status(status).json(payload);
}

module.exports = {
  AppError,
  notFoundHandler,
  errorHandler,
};