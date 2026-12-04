import Field from './Field.jsx';
import CalendarPicker from './CalendarPicker.jsx';
import {
  calculateFare,
  describeJourney,
  expandRange,
  FARE_PER_DAY,
  formatFare,
  JOURNEY_MODES,
} from '../utils/passenger.js';

const LABELS = {
  Single: 'Date of journey',
  Range: 'Journey range',
  Multiple: 'Journey dates',
};

export default function JourneyDates({
  mode,
  dates,
  onChange,
  idPrefix,
  modeError,
  datesError,
  farePerDay = FARE_PER_DAY,
}) {
  const calculatedFare = calculateFare(dates, farePerDay);
  const days = dates.length;

  function handleModeChange(event) {
    const nextMode = event.target.value;
    let nextDates = [...dates];
    if (nextMode === 'Single') nextDates = dates.slice(0, 1);
    else if (nextMode === 'Range' && dates.length > 1) {
      nextDates = expandRange(dates[0], dates[dates.length - 1]);
    }
    onChange({ journeyMode: nextMode, journeyDates: nextDates });
  }

  return (
    <div className="journey-dates">
      <div className="journey-row">
        <Field
          label="Journey type"
          htmlFor={idPrefix + '-mode'}
          error={modeError}
          hint="Range = continuous days; Multiple = separate or alternate days"
          required
        >
          <select id={idPrefix + '-mode'} value={mode} onChange={handleModeChange}>
            {JOURNEY_MODES.map((option) => (
              <option key={option} value={option}>{option}</option>
            ))}
          </select>
        </Field>

        <Field
          label={LABELS[mode] || 'Journey Dates'}
          htmlFor={idPrefix + '-calendar'}
          error={datesError}
          hint={dates.length ? describeJourney(mode, dates) : undefined}
          required
        >
          <CalendarPicker
            id={idPrefix + '-calendar'}
            mode={mode}
            dates={dates}
            onChange={(nextDates) => onChange({ journeyDates: nextDates })}
          />
        </Field>
      </div>

      {calculatedFare > 0 && (
        <div className="fare-preview">
          <span>Calculated fare</span>
          <strong>{formatFare(calculatedFare)}</strong>
          <small>{days} {days === 1 ? 'day' : 'days'} × {formatFare(farePerDay)}</small>
        </div>
      )}
    </div>
  );
}
