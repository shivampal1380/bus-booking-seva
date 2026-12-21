export const GENDERS = ['Male', 'Female', 'Other'];
export const PASSENGER_TYPES = ['Satsang', 'Sewadal'];
export const FARE_STATUSES = ['Pending', 'Cash', 'Online', 'Partial'];
export const JOURNEY_MODES = ['Single', 'Range', 'Multiple', 'Stay'];
export const JOURNEYS = ['Ground', 'Andheri', 'Both side'];
export const COMMON_KEYS = ['contact', 'area', 'journeyMode', 'journeyDates'];
export const FARE_PER_DAY = 190;
export const STAY_FARE = 180;

// advance-sewa stays run over the New Year period, so selecting Stay prefills
// the stay span instead of making the user pick both dates by hand.
export const STAY_DATE_PRESETS = {
  'advance-sewa': { start: '2026-12-31', end: '2027-01-03' },
};

export function toISODate(date) {
  const pad = (number) => String(number).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function todayISO() {
  return toISODate(new Date());
}

export function isValidDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

// Stay bookings are one continuous stay and pay a single flat fare, so they do
// not use one fare row per journey date like Range/Multiple bookings do.
export function usesDateFares(mode, dates = []) {
  return mode !== 'Stay' && (Array.isArray(dates) ? dates : []).length > 1;
}

export function calculateFare(dates = [], farePerDay = FARE_PER_DAY, mode = 'Range', stayFare = STAY_FARE) {
  const chargeDates = fareDatesFor(mode, dates);
  const days = chargeDates.length;
  if (!days) return 0;
  if (mode === 'Stay') return Number(stayFare || STAY_FARE);
  return days * Number(farePerDay || FARE_PER_DAY);
}

export function formatFare(amount) {
  return `₹${Number(amount || 0).toLocaleString('en-IN')}`;
}

export function expandRange(start, end) {
  if (!isValidDate(start) || !isValidDate(end) || end < start) return [];
  const [year, month, day] = start.split('-').map(Number);
  const cursor = new Date(Date.UTC(year, month - 1, day));
  const [endYear, endMonth, endDay] = end.split('-').map(Number);
  const last = Date.UTC(endYear, endMonth - 1, endDay);
  const dates = [];
  while (cursor.getTime() <= last && dates.length < 366) {
    dates.push(cursor.toISOString().slice(0, 10));
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return dates;
}

// The prefilled stay span for an event, or an empty list when it has none.
export function stayPresetDates(eventKey) {
  const preset = STAY_DATE_PRESETS[eventKey];
  if (!preset) return [];
  return expandRange(preset.start, preset.end);
}

export function formatDate(value) {
  if (!isValidDate(value)) return '—';
  const [year, month, day] = value.split('-').map(Number);
  return new Date(year, month - 1, day).toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function describeJourney(mode, dates = []) {
  if (!dates.length) return '—';
  if ((mode === 'Range' || mode === 'Stay') && dates.length > 1) {
    const span = `${formatDate(dates[0])} → ${formatDate(dates[dates.length - 1])}`;
    return mode === 'Stay' ? `${span} (${dates.length}-day stay)` : `${span} (${dates.length} days)`;
  }
  return dates.map(formatDate).join(', ');
}

export function createDateFare(date, template = {}) {
  const status = FARE_STATUSES.includes(template.fareStatus) ? template.fareStatus : 'Pending';
  return {
    date,
    journey: JOURNEYS.includes(template.journey) ? template.journey : 'Ground',
    fareStatus: status,
    fareAmount: status === 'Pending' ? '' : template.fareAmount ?? '',
    paymentDate: status === 'Pending' ? '' : template.paymentDate || '',
    transactionId: status === 'Online' ? template.transactionId || '' : '',
  };
}

// Keeps one fare row per journey date while preserving anything already entered.
export function syncDateFares(dates = [], existing = [], template = {}) {
  const uniqueDates = [...new Set((Array.isArray(dates) ? dates : []).filter(isValidDate))].sort();
  const byDate = new Map(
    (Array.isArray(existing) ? existing : [])
      .filter((fare) => fare && isValidDate(fare.date))
      .map((fare) => [fare.date, fare])
  );

  return uniqueDates.map((date) => {
    const found = byDate.get(date);
    return found ? { ...createDateFare(date), ...found, date } : createDateFare(date, template);
  });
}

// Keeps fare values even when their journey date is temporarily removed from the draft.
export function collectDateFares(...collections) {
  const byDate = new Map();

  collections.forEach((collection) => {
    (Array.isArray(collection) ? collection : []).forEach((fare) => {
      if (!fare || !isValidDate(fare.date)) return;
      byDate.set(fare.date, { ...(byDate.get(fare.date) || {}), ...fare, date: fare.date });
    });
  });

  return [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
}

export function fareDatesFor(mode, dates = []) {
  const sorted = [...(Array.isArray(dates) ? dates : [])].sort();
  return mode === 'Range' && sorted.length > 1
    ? [sorted[0], sorted[sorted.length - 1]]
    : sorted;
}

// Applies a draft change and re-syncs visible fare rows from the retained fare history.
export function applyPassengerPatch(passenger, patch) {
  const draft = { ...passenger, ...patch };
  const history = collectDateFares(
    passenger.dateFareHistory,
    passenger.dateFares,
    patch.dateFares
  );
  const dates = fareDatesFor(draft.journeyMode, draft.journeyDates);

  draft.dateFareHistory = history;
  draft.dateFares = usesDateFares(draft.journeyMode, dates)
    ? syncDateFares(dates, history)
    : [];
  return draft;
}

export function buildInitialDraft(common) {
  const journeyDates = [...(common?.journeyDates || [])];
  const journeyMode = common?.journeyMode || 'Single';
  const fareDates = fareDatesFor(journeyMode, journeyDates);
  return {
    name: '',
    gender: '',
    passengerType: '',
    contact: common?.contact || '',
    area: common?.area || '',
    journeyMode,
    journeyDates,
    journey: 'Ground',
    fareStatus: '',
    fareAmount: '',
    paymentDate: '',
    transactionId: '',
    remarks: '',
    dateFares: usesDateFares(journeyMode, fareDates) ? syncDateFares(fareDates) : [],
    dateFareHistory: [],
  };
}

export function fromRecord(record) {
  const journeyDates = [...(record.journeyDates || [])];
  const journeyMode = record.journeyMode || 'Single';
  const fareDates = fareDatesFor(journeyMode, journeyDates);
  const usesRows = usesDateFares(journeyMode, fareDates);
  const storedFares = (Array.isArray(record.dateFares) ? record.dateFares : []).map((fare) => ({
    date: fare.date,
    journey: fare.journey || record.journey || 'Ground',
    fareStatus: fare.fareStatus || '',
    fareAmount: fare.fareAmount === null || fare.fareAmount === undefined ? '' : String(fare.fareAmount),
    paymentDate: fare.paymentDate || '',
    transactionId: fare.transactionId || '',
  }));
  const legacyTemplate = {
    journey: record.journey || 'Ground',
    fareStatus: record.fareStatus || 'Pending',
    fareAmount: record.fareAmount === null || record.fareAmount === undefined ? '' : String(record.fareAmount),
    paymentDate: record.paymentDate || '',
    transactionId: record.transactionId || '',
  };
  const dateFares = usesRows ? syncDateFares(fareDates, storedFares, legacyTemplate) : [];

  return {
    eventKey: record.eventKey || 'advance-sewa',
    name: record.name || '',
    gender: record.gender || '',
    passengerType: record.passengerType || '',
    contact: record.contact || '',
    area: record.area || '',
    journeyMode,
    journeyDates,
    journey: record.journey || 'Ground',
    fareStatus: record.fareStatus || '',
    fareAmount: legacyTemplate.fareAmount,
    paymentDate: record.paymentDate || '',
    transactionId: record.transactionId || '',
    remarks: record.remarks || '',
    dateFares,
    dateFareHistory: collectDateFares(storedFares, dateFares),
  };
}

export function toPayload(passenger, eventKey = passenger.eventKey || 'advance-sewa') {
  const journeyDates = [...(passenger.journeyDates || [])].filter(isValidDate).sort();
  const fareDates = fareDatesFor(passenger.journeyMode, journeyDates);
  const usesRows = usesDateFares(passenger.journeyMode, fareDates);
  const isPending = passenger.fareStatus === 'Pending';
  const passengerAmount =
    passenger.fareAmount === '' || passenger.fareAmount === null || passenger.fareAmount === undefined
      ? null
      : Number(passenger.fareAmount);

  const dateFares = usesRows
    ? syncDateFares(fareDates, passenger.dateFares || []).map((fare) => ({
        date: fare.date,
        journey: fare.journey || passenger.journey || 'Ground',
        fareStatus: fare.fareStatus || '',
        fareAmount:
          fare.fareStatus === 'Pending' || fare.fareAmount === '' || fare.fareAmount === null || fare.fareAmount === undefined
            ? null
            : Number(fare.fareAmount),
        paymentDate: fare.fareStatus === 'Pending' ? null : fare.paymentDate || null,
        transactionId: fare.fareStatus === 'Online' ? (fare.transactionId || '').trim() : null,
      }))
    : [];

  return {
    eventKey,
    name: (passenger.name || '').trim(),
    gender: passenger.gender || '',
    passengerType: passenger.passengerType || '',
    contact: String(passenger.contact ?? '').trim(),
    area: (passenger.area || '').trim(),
    journeyMode: passenger.journeyMode || 'Single',
    journeyDates,
    journey: passenger.journey || 'Ground',
    dateFares,
    fareStatus: usesRows ? 'Pending' : passenger.fareStatus || '',
    fareAmount: usesRows || isPending ? null : passengerAmount,
    paymentDate: usesRows || isPending ? null : passenger.paymentDate || null,
    transactionId: usesRows || passenger.fareStatus !== 'Online' ? null : (passenger.transactionId || '').trim(),
    remarks: String(passenger.remarks || '').trim(),
  };
}

function validateFareDetails(fare = {}) {
  const errors = {};
  const status = fare.fareStatus || '';
  if (!FARE_STATUSES.includes(status)) errors.fareStatus = 'Select a fare status.';
  if (!JOURNEYS.includes(fare.journey || 'Ground')) errors.journey = 'Select a journey.';

  if (status !== 'Pending') {
    const amount = Number(fare.fareAmount);
    if (
      fare.fareAmount === '' ||
      fare.fareAmount === null ||
      fare.fareAmount === undefined ||
      !Number.isFinite(amount) ||
      amount <= 0
    ) {
      errors.fareAmount = 'Enter a fare amount greater than 0.';
    }
    if (!isValidDate(fare.paymentDate)) errors.paymentDate = 'Select a payment date.';
  }

  if (status === 'Online') {
    const transactionId = (fare.transactionId || '').trim();
    if (!transactionId) errors.transactionId = 'Enter the transaction ID.';
    else if (transactionId.length > 100) errors.transactionId = 'Transaction ID is too long.';
  }

  return errors;
}

export function validatePassenger(passenger) {
  const errors = {};
  const name = (passenger.name || '').trim();
  if (!name) errors.name = 'Name is required.';
  else if (name.length > 100) errors.name = 'Name must be 100 characters or fewer.';

  if (!GENDERS.includes(passenger.gender)) errors.gender = 'Select a gender.';

  if (!PASSENGER_TYPES.includes(passenger.passengerType)) errors.passengerType = 'Select a type.';

  const contact = String(passenger.contact ?? '').trim();
  if (!contact) errors.contact = 'Contact is required.';
  else if (!/^\d{10}$/.test(contact)) errors.contact = 'Contact must be 10 digits.';

  const area = (passenger.area || '').trim();
  if (!area) errors.area = 'Area is required.';
  else if (area.length > 100) errors.area = 'Area must be 100 characters or fewer.';

  if (!JOURNEY_MODES.includes(passenger.journeyMode)) errors.journeyMode = 'Select a journey type.';

  if (!JOURNEYS.includes(passenger.journey || 'Ground')) errors.journey = 'Select a journey.';

  const rawDates = Array.isArray(passenger.journeyDates) ? passenger.journeyDates : [];
  const dates = [...new Set(rawDates.filter(isValidDate))].sort();
  if (!dates.length) errors.journeyDates = 'Select at least one journey date.';
  else if (dates.length !== rawDates.length) errors.journeyDates = 'Journey dates must be valid and unique.';
  else if (passenger.journeyMode === 'Single' && dates.length !== 1) {
    errors.journeyDates = 'Select exactly one date for a single journey.';
  } else if (passenger.journeyMode === 'Range' || passenger.journeyMode === 'Stay') {
    const consecutive = dates.every(
      (date, index) => index === 0 || expandRange(dates[index - 1], date).length === 2
    );
    if (dates.length < 2 || !consecutive) {
      errors.journeyDates =
        passenger.journeyMode === 'Stay'
          ? 'A stay must be consecutive dates, e.g. 31-Dec-2026 to 02-Jan-2027.'
          : 'A range must be consecutive dates, e.g. 31-Dec-2026 to 02-Jan-2027.';
    }
  }

  if (usesDateFares(passenger.journeyMode, dates)) {
    // Range journeys collect fare only for start and end dates.
    const fareDates = fareDatesFor(passenger.journeyMode, dates);
    const rawFares = Array.isArray(passenger.dateFares) ? passenger.dateFares : [];
    const byDate = new Map();
    let structuralError = '';

    rawFares.forEach((fare) => {
      if (!fare || !isValidDate(fare.date)) return;
      if (byDate.has(fare.date)) structuralError = 'Fare dates must be unique.';
      else byDate.set(fare.date, fare);
    });

    const missing = fareDates.filter((date) => !byDate.has(date));
    const unknown = [...byDate.keys()].filter((date) => !fareDates.includes(date));
    if (missing.length || unknown.length) {
      structuralError = 'Enter fare details for every journey date.';
    }

    const fareErrors = {};
    if (structuralError) fareErrors._ = structuralError;

    fareDates.forEach((date) => {
      const rowErrors = validateFareDetails(byDate.get(date) || {});
      if (Object.keys(rowErrors).length) fareErrors[date] = rowErrors;
    });

    if (Object.keys(fareErrors).length) errors.dateFares = fareErrors;
  } else {
    Object.assign(errors, validateFareDetails(passenger));
  }

  const remarks = String(passenger.remarks || '').trim();
  if (remarks.length > 500) errors.remarks = 'Remarks must be 500 characters or fewer.';

  return errors;
}
