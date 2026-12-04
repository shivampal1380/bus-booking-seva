import { validateAreaName } from '../utils/validation.js';

export function validateAreaBody(req, res, next) {
  const body = req.body;
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return res.status(400).json({
      error: { message: 'Request body must be an area object.', details: {} },
    });
  }

  const { value, errors } = validateAreaName(body);
  if (Object.keys(errors).length) {
    return res.status(400).json({
      error: { message: 'Please correct the highlighted fields.', details: errors },
    });
  }

  req.area = value;
  next();
}
