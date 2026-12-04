import { validatePassenger } from '../utils/validation.js';

function failure(res, message, details) {
  return res.status(400).json({ error: { message, details } });
}

export function validatePassengerBody(req, res, next) {
  const body = req.body;
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return failure(res, 'Request body must be a passenger object.', {});
  }

  const { value, errors } = validatePassenger(body);
  if (Object.keys(errors).length) {
    return failure(res, 'Please correct the highlighted fields.', errors);
  }

  req.passenger = value;
  next();
}

export function validateBatchBody(req, res, next) {
  const passengers = req.body?.passengers;
  if (!Array.isArray(passengers) || passengers.length === 0) {
    return failure(res, 'Passengers must be a non-empty array.', {});
  }

  const values = [];
  const details = {};
  passengers.forEach((passenger, index) => {
    const { value, errors } = validatePassenger(passenger);
    if (Object.keys(errors).length) details[index] = errors;
    values.push(value);
  });

  if (Object.keys(details).length) {
    return failure(res, 'Please correct the highlighted fields.', details);
  }

  req.passengers = values;
  next();
}
