export const GENDERS = ['Male', 'Female', 'Other'];
export const PASSENGER_TYPES = ['Satsang', 'Sewadal'];
export const FARE_STATUSES = ['Pending', 'Cash', 'Online', 'Partial'];
export const JOURNEY_MODES = ['Single', 'Range', 'Multiple', 'Stay'];
export const JOURNEYS = ['Ground', 'Andheri', 'Both side'];
export const EVENT_KEYS = ['advance-sewa', 'sant-samagam'];
export const DEFAULT_EVENT_KEY = 'advance-sewa';

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const CONTACT_PATTERN = /^\d{10}$/;
const MAX_JOURNEY_DATES = 60;

function asString(value) {
  if (value === undefined || value === null) return '';
  return String(value).trim();
}

export function validateEventKey(input) {
  const eventKey = asString(input) || DEFAULT_EVENT_KEY;
  if (!EVENT_KEYS.includes(eventKey)) {
    return { value: DEFAULT_EVENT_KEY, errors: { eventKey: 'Select a valid event.' } };
  }
  return { value: eventKey, errors: {} };
}

function isValidDate(value) {
  if (typeof value !== 'string' || !DATE_PATTERN.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

function dayNumber(value) {
  const [year, month, day] = value.split('-').map(Number);
  return Date.UTC(year, month - 1, day) / 86400000;
}

function isConsecutive(sortedDates) {
  return sortedDates.every((date, index) => index === 0 || dayNumber(date) - dayNumber(sortedDates[index - 1]) === 1);
}

function validateFareDetails(source) {
  const errors = {};
  const fareStatus = asString(source?.fareStatus);
  if (!FARE_STATUSES.includes(fareStatus)) errors.fareStatus = 'Select a valid fare status.';

  const isPending = fareStatus === 'Pending';
  let fareAmount = null;
  if (isPending) {
    const supplied = source?.fareAmount;
    if (supplied !== undefined && supplied !== null && asString(supplied) !== '' && Number(supplied) !== 0) {
      errors.fareAmount = 'Fare amount must be empty when the status is Pending.';
    }
  } else {
    const supplied = source?.fareAmount;
    if (supplied === undefined || supplied === null || asString(supplied) === '') {
      errors.fareAmount = 'Fare amount is required.';
    } else {
      const amount = Number(supplied);
      if (!Number.isFinite(amount) || amount <= 0) {
        errors.fareAmount = 'Fare amount must be a number greater than 0.';
      } else {
        fareAmount = Math.round(amount * 100) / 100;
      }
    }
  }

  let paymentDate = null;
  if (isPending) {
    if (asString(source?.paymentDate) !== '') {
      errors.paymentDate = 'Payment date must be empty when the status is Pending.';
    }
  } else {
    if (!isValidDate(source?.paymentDate)) errors.paymentDate = 'Payment date is required.';
    else paymentDate = source.paymentDate;
  }

  let transactionId = null;
  if (fareStatus === 'Online') {
    const txn = asString(source?.transactionId);
    if (!txn) errors.transactionId = 'Transaction ID is required for online payments.';
    else if (txn.length > 100) errors.transactionId = 'Transaction ID must be 100 characters or fewer.';
    else if (!/^\d+$/.test(txn)) errors.transactionId = 'Transaction ID must contain digits only.';
    else transactionId = txn;
  } else if (asString(source?.transactionId) !== '') {
    errors.transactionId = 'Transaction ID is only allowed for Online payments.';
  }

  const journey = asString(source?.journey) || 'Ground';
  if (!JOURNEYS.includes(journey)) errors.journey = 'Select a valid journey.';

  return {
    value: { journey, fareStatus, fareAmount, paymentDate, transactionId },
    errors,
  };
}

/**
 * Validates the from/to query used by the journey-date report.
 */
export function validateDateRange(query) {
  const errors = {};
  const from = asString(query?.from);
  const to = asString(query?.to) || from;

  if (!isValidDate(from)) errors.from = 'Enter a valid from date.';
  else if (!isValidDate(to)) errors.to = 'Enter a valid to date.';
  else if (to < from) errors.to = 'To date must be on or after the from date.';
  else if (dayNumber(to) - dayNumber(from) > 366) errors.to = 'Select a range of 366 days or fewer.';

  return { value: { from, to }, errors };
}

export const USER_ROLES = ['admin', 'user'];
const USERNAME_PATTERN = /^[a-zA-Z0-9._-]+$/;

/**
 * Validates and normalizes one login account.
 */
export function validateUser(input) {
  const source = input && typeof input === 'object' && !Array.isArray(input) ? input : {};
  const errors = {};

  const username = asString(source.username);
  const password = typeof source.password === 'string' ? source.password : '';
  const role = asString(source.role) || 'user';
  const label = asString(source.label) || (role === 'admin' ? 'Administrator' : 'User');

  if (!username) errors.username = 'Username is required.';
  else if (username.length < 3) errors.username = 'Username must be at least 3 characters.';
  else if (username.length > 40) errors.username = 'Username must be 40 characters or fewer.';
  else if (!USERNAME_PATTERN.test(username)) {
    errors.username = 'Use only letters, numbers, dot, dash or underscore.';
  }

  if (!password) errors.password = 'Password is required.';
  else if (password.length < 6) errors.password = 'Password must be at least 6 characters.';
  else if (password.length > 100) errors.password = 'Password must be 100 characters or fewer.';

  if (!USER_ROLES.includes(role)) errors.role = 'Select a valid role.';
  if (label.length > 60) errors.label = 'Label must be 60 characters or fewer.';

  return { value: { username, password, role, label }, errors };
}

/**
 * Validates and normalizes one configurable area name.
 */
export function validateAreaName(input) {
  const name = asString(input && typeof input === 'object' ? input.name : input);
  const errors = {};
  if (!name) errors.name = 'Area name is required.';
  else if (name.length > 100) errors.name = 'Area name must be 100 characters or fewer.';
  return { value: { name }, errors };
}

/**
 * Validates and normalizes the per-day and flat stay fares for an event.
 * `stayFare` may be omitted by older clients; in that case it is left unchanged.
 */
export function validateFareConfig(input) {
  const source = input && typeof input === 'object' ? input : {};
  const raw = source.farePerDay;
  const rawStay = source.stayFare;
  const errors = {};
  let farePerDay = null;
  let stayFare = null;

  if (raw === undefined || raw === null || asString(raw) === '') {
    errors.farePerDay = 'Fare per day is required.';
  } else {
    const amount = Number(raw);
    if (!Number.isFinite(amount) || amount <= 0) {
      errors.farePerDay = 'Fare per day must be a number greater than 0.';
    } else if (amount > 100000) {
      errors.farePerDay = 'Fare per day must be 100000 or less.';
    } else {
      farePerDay = Math.round(amount * 100) / 100;
    }
  }

  if (rawStay !== undefined && rawStay !== null && asString(rawStay) !== '') {
    const amount = Number(rawStay);
    if (!Number.isFinite(amount) || amount <= 0) {
      errors.stayFare = 'Stay fare must be a number greater than 0.';
    } else if (amount > 100000) {
      errors.stayFare = 'Stay fare must be 100000 or less.';
    } else {
      stayFare = Math.round(amount * 100) / 100;
    }
  }

  return { value: { farePerDay, stayFare }, errors };
}

/**
 * Validates and normalizes one passenger.
 * Returns { value, errors } where errors is keyed by API field name.
 * Multi-date passengers use value.dateFares for one fare per journey date.
 */
export function validatePassenger(input) {
  const source = input && typeof input === 'object' && !Array.isArray(input) ? input : {};
  const errors = {};
  const value = {};

  const event = validateEventKey(source.eventKey);
  Object.assign(errors, event.errors);
  value.eventKey = event.value;

  const name = asString(source.name);
  if (!name) errors.name = 'Name is required.';
  else if (name.length > 100) errors.name = 'Name must be 100 characters or fewer.';
  value.name = name;

  const gender = asString(source.gender);
  if (!GENDERS.includes(gender)) errors.gender = 'Select a valid gender.';
  value.gender = gender;

  const passengerType = asString(source.passengerType);
  if (!PASSENGER_TYPES.includes(passengerType)) errors.passengerType = 'Select a valid type.';
  value.passengerType = passengerType;

  const contact = asString(source.contact);
  if (!contact) errors.contact = 'Contact is required.';
  else if (!CONTACT_PATTERN.test(contact)) errors.contact = 'Contact must be a 10-digit number.';
  value.contact = contact;

  const area = asString(source.area);
  if (!area) errors.area = 'Area is required.';
  else if (area.length > 100) errors.area = 'Area must be 100 characters or fewer.';
  value.area = area;

  const journeyMode = asString(source.journeyMode);
  if (!JOURNEY_MODES.includes(journeyMode)) errors.journeyMode = 'Select a valid journey type.';
  value.journeyMode = journeyMode;

  const journey = asString(source.journey) || 'Ground';
  if (!JOURNEYS.includes(journey)) errors.journey = 'Select a valid journey.';
  value.journey = journey;

  const rawDates = Array.isArray(source.journeyDates) ? source.journeyDates : [];
  const dates = [...new Set(rawDates.filter(isValidDate))].sort();
  if (rawDates.length === 0) {
    errors.journeyDates = 'Select at least one journey date.';
  } else if (dates.length !== rawDates.length) {
    errors.journeyDates = 'Journey dates must be valid and unique.';
  } else if (dates.length > MAX_JOURNEY_DATES) {
    errors.journeyDates = `Select no more than ${MAX_JOURNEY_DATES} journey dates.`;
  } else if (journeyMode === 'Single' && dates.length !== 1) {
    errors.journeyDates = 'Select exactly one date for a single journey.';
  } else if (
    (journeyMode === 'Range' || journeyMode === 'Stay') &&
    (dates.length < 2 || !isConsecutive(dates))
  ) {
    errors.journeyDates =
      journeyMode === 'Stay'
        ? 'A stay must be consecutive dates, e.g. 31-Dec-2026 to 02-Jan-2027.'
        : 'A range must be consecutive dates, e.g. 31-Dec-2026 to 02-Jan-2027.';
  }
  value.journeyDates = dates;

  if (dates.length > 1 && journeyMode !== 'Stay') {
    // Range journeys collect fare only for start and end dates.
    const fareDates =
      journeyMode === 'Range'
        ? [...new Set([dates[0], dates[dates.length - 1]].filter(Boolean))]
        : dates;
    const rawFares = Array.isArray(source.dateFares) ? source.dateFares : [];
    const byDate = new Map();
    let structuralError = '';

    rawFares.forEach((fare) => {
      const date = asString(fare?.date);
      if (byDate.has(date)) structuralError = 'Fare dates must be unique.';
      else byDate.set(date, fare);
    });

    const missing = fareDates.filter((date) => !byDate.has(date));
    const unknown = [...byDate.keys()].filter((date) => !fareDates.includes(date));
    if (missing.length || unknown.length) {
      structuralError = 'Enter fare details for every journey date.';
    }

    const fareErrors = {};
    if (structuralError) fareErrors._ = structuralError;

    value.dateFares = fareDates.map((date) => {
      const fare = validateFareDetails(byDate.get(date) || {});
      if (Object.keys(fare.errors).length) fareErrors[date] = fare.errors;
      return { date, ...fare.value };
    });

    if (Object.keys(fareErrors).length) errors.dateFares = fareErrors;

    // Passenger-level fare columns are kept for backward compatibility only.
    value.fareStatus = 'Pending';
    value.fareAmount = null;
    value.paymentDate = null;
    value.transactionId = null;
  } else {
    const fare = validateFareDetails(source);
    Object.assign(value, fare.value);
    Object.assign(errors, fare.errors);
    value.dateFares = [];
  }

  const remarks = asString(source.remarks);
  if (remarks.length > 500) errors.remarks = 'Remarks must be 500 characters or fewer.';
  value.remarks = remarks;

  return { value, errors };
}
