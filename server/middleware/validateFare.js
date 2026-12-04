import { validateFareConfig } from '../utils/validation.js';

export function validateFareBody(req, res, next) {
  const body = req.body;
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return res.status(400).json({
      error: { message: 'Request body must be a fare configuration object.', details: {} },
    });
  }

  const { value, errors } = validateFareConfig(body);
  if (Object.keys(errors).length) {
    return res.status(400).json({
      error: { message: 'Please correct the highlighted fields.', details: errors },
    });
  }

  req.fareConfig = value;
  next();
}
