import { validateEventKey } from '../utils/validation.js';

export function validateEventQuery(req, res, next) {
  const { value, errors } = validateEventKey(req.query?.eventKey);
  if (Object.keys(errors).length) {
    return res.status(400).json({
      error: { message: 'Select a valid event.', details: errors },
    });
  }

  req.eventKey = value;
  next();
}
