import { validateUser } from '../utils/validation.js';

export function validateUserBody(req, res, next) {
  const body = req.body;
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return res.status(400).json({
      error: { message: 'Request body must be a user object.', details: {} },
    });
  }

  const { value, errors } = validateUser(body);
  if (Object.keys(errors).length) {
    return res.status(400).json({
      error: { message: 'Please correct the highlighted fields.', details: errors },
    });
  }

  req.userInput = value;
  next();
}
