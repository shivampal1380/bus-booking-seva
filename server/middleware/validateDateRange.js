import { validateDateRange } from '../utils/validation.js';

export function validateDateRangeQuery(req, res, next) {
  const { value, errors } = validateDateRange(req.query);
  if (Object.keys(errors).length) {
    return res.status(400).json({
      error: { message: 'Please enter a valid date range.', details: errors },
    });
  }

  req.dateRange = value;
  next();
}
