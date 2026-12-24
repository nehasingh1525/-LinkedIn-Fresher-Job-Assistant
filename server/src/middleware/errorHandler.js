import multer from 'multer';

export function errorHandler(error, req, res, _next) {
  if (process.env.NODE_ENV !== 'test') {
    console.error(`[${req.method} ${req.originalUrl}]`, error);
  }

  if (error instanceof multer.MulterError) {
    const message = error.code === 'LIMIT_FILE_SIZE'
      ? 'Resume file must be 5 MB or smaller.'
      : error.message;
    return res.status(400).json({ error: message });
  }

  if (error?.name === 'CastError') {
    return res.status(400).json({ error: 'Invalid resource identifier.' });
  }

  if (error?.code === 11000) {
    return res.status(409).json({ error: 'A duplicate record already exists.' });
  }

  const status = error?.status || 500;
  const message = status >= 500
    ? 'An unexpected server error occurred.'
    : (error?.message || 'Request failed.');

  return res.status(status).json({ error: message });
}
