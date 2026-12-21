import Field from './Field.jsx';
import AreaSelect from './AreaSelect.jsx';
import JourneyDates from './JourneyDates.jsx';
import DateFares from './DateFares.jsx';
import {
  calculateFare,
  fareDatesFor,
  FARE_PER_DAY,
  FARE_STATUSES,
  formatFare,
  GENDERS,
  JOURNEYS,
  PASSENGER_TYPES,
  STAY_FARE,
  usesDateFares,
} from '../utils/passenger.js';

export default function PassengerForm({
  passenger,
  errors,
  onChange,
  onPatch,
  nameInputRef,
  idPrefix,
  areas = [],
  farePerDay = FARE_PER_DAY,
  stayFare = STAY_FARE,
  eventKey,
}) {
  const isPending = passenger.fareStatus === 'Pending';
  const showPayment = ['Cash', 'Online', 'Partial'].includes(passenger.fareStatus);
  const showTransaction = passenger.fareStatus === 'Online';
  const prefix = idPrefix || 'passenger';
  const isStay = passenger.journeyMode === 'Stay';
  const calculatedFare = calculateFare(
    passenger.journeyDates,
    farePerDay,
    passenger.journeyMode,
    stayFare
  );
  const fareDates = fareDatesFor(passenger.journeyMode, passenger.journeyDates || []);
  const usesDateRows = usesDateFares(passenger.journeyMode, fareDates);

  const change = (field) => (event) => onChange(field, event.target.value);
  const changeDigits = (field, maxLength) => (event) =>
    onChange(field, event.target.value.replace(/\D/g, '').slice(0, maxLength));

  function handleStatusChange(event) {
    const status = event.target.value;
    if (status === 'Pending') {
      onPatch({ fareStatus: status, fareAmount: '', paymentDate: '', transactionId: '' });
      return;
    }
    const patch = { fareStatus: status };
    if (status !== 'Online') patch.transactionId = '';
    onPatch(patch);
  }

  return (
    <div className="form-body">
      <div className="form-section">
        <div className="section-label"><span>01</span> Passenger details</div>
        <div className="grid grid-3">
          <Field label="Name" htmlFor={prefix + '-name'} error={errors.name} required>
            <input
              id={prefix + '-name'}
              ref={nameInputRef}
              type="text"
              maxLength={100}
              placeholder="Full name"
              value={passenger.name}
              onChange={change('name')}
            />
          </Field>

          <Field label="Gender" htmlFor={prefix + '-gender'} error={errors.gender} required>
            <select id={prefix + '-gender'} value={passenger.gender} onChange={change('gender')}>
              <option value="">Select gender</option>
              {GENDERS.map((gender) => (
                <option key={gender} value={gender}>{gender}</option>
              ))}
            </select>
          </Field>

          <Field label="Type" htmlFor={prefix + '-type'} error={errors.passengerType} required>
            <select id={prefix + '-type'} value={passenger.passengerType} onChange={change('passengerType')}>
              <option value="">Select type</option>
              {PASSENGER_TYPES.map((option) => (
                <option key={option} value={option}>{option}</option>
              ))}
            </select>
          </Field>
        </div>

        <div className="grid grid-2">
          <Field label="Contact" htmlFor={prefix + '-contact'} error={errors.contact} hint="10-digit mobile number" required>
            <input
              id={prefix + '-contact'}
              type="tel"
              inputMode="numeric"
              pattern="[0-9]*"
              maxLength={10}
              placeholder="9876543210"
              value={passenger.contact}
              onChange={changeDigits('contact', 10)}
            />
          </Field>

          <Field label="Area" htmlFor={prefix + '-area'} error={errors.area} required>
            <AreaSelect
              id={prefix + '-area'}
              areas={areas}
              value={passenger.area}
              onChange={(area) => onChange('area', area)}
            />
          </Field>
        </div>
      </div>

      <div className="form-section">
        <div className="section-label"><span>02</span> Journey</div>
        <JourneyDates
          mode={passenger.journeyMode}
          dates={passenger.journeyDates || []}
          onChange={onPatch}
          idPrefix={prefix + '-journey'}
          modeError={errors.journeyMode}
          datesError={errors.journeyDates}
          farePerDay={farePerDay}
          stayFare={stayFare}
          eventKey={eventKey}
        />
      </div>

      <div className="form-section">
        <div className="section-label">
          <span>03</span> Fare &amp; payment
          {usesDateRows && <small className="section-note"> · recorded for each journey date</small>}
          {isStay && <small className="section-note"> · one flat fare for the whole stay</small>}
        </div>

        {!usesDateRows && (
          <div className="grid grid-2">
            <Field label="Journey" htmlFor={prefix + '-journey'} error={errors.journey} required>
              <select
                id={prefix + '-journey'}
                value={passenger.journey || 'Ground'}
                onChange={(event) => onChange('journey', event.target.value)}
              >
                {JOURNEYS.map((journey) => (
                  <option key={journey} value={journey}>{journey}</option>
                ))}
              </select>
            </Field>
          </div>
        )}

        {usesDateRows ? (
          <DateFares
            dates={fareDates}
            fares={passenger.dateFares || []}
            errors={errors.dateFares}
            onChange={(fares) => onPatch({ dateFares: fares })}
            idPrefix={prefix + '-date-fare'}
            farePerDay={farePerDay}
          />
        ) : (
          <>
            <div className="grid grid-2">
              <Field label="Fare status" htmlFor={prefix + '-fare-status'} error={errors.fareStatus} required>
                <select id={prefix + '-fare-status'} value={passenger.fareStatus} onChange={handleStatusChange}>
                  <option value="">Select fare status</option>
                  {FARE_STATUSES.map((status) => (
                    <option key={status} value={status}>{status}</option>
                  ))}
                </select>
              </Field>

              <Field
                label="Fare amount"
                htmlFor={prefix + '-fare-amount'}
                error={errors.fareAmount}
                hint={
                  isPending
                    ? 'Disabled while the fare is Pending'
                    : calculatedFare
                      ? undefined
                      : 'Enter the paid or due amount'
                }
                className={isPending ? 'is-disabled' : ''}
                required={!isPending}
              >
                <input
                  id={prefix + '-fare-amount'}
                  type="number"
                  inputMode="decimal"
                  min="0"
                  step="0.01"
                  placeholder="0.00"
                  disabled={isPending}
                  value={passenger.fareAmount}
                  onChange={change('fareAmount')}
                />
                {!isPending && calculatedFare > 0 && (
                  <button
                    type="button"
                    className="fare-apply"
                    onClick={() => onChange('fareAmount', String(calculatedFare))}
                  >
                    Use {formatFare(calculatedFare)}
                    <small>
                      {isStay
                        ? `${passenger.journeyDates.length} ${passenger.journeyDates.length === 1 ? 'day' : 'days'} · flat stay fare`
                        : `${passenger.journeyDates.length} ${passenger.journeyDates.length === 1 ? 'day' : 'days'} × ${formatFare(farePerDay)}`}
                    </small>
                  </button>
                )}
              </Field>
            </div>

            {(showPayment || showTransaction) && (
              <div className="grid grid-2 conditional-block">
                {showPayment && (
                  <Field label="Payment date" htmlFor={prefix + '-payment-date'} error={errors.paymentDate} required>
                    <input
                      id={prefix + '-payment-date'}
                      type="date"
                      value={passenger.paymentDate}
                      onChange={change('paymentDate')}
                    />
                  </Field>
                )}

                {showTransaction && (
                  <Field label="Transaction ID" htmlFor={prefix + '-transaction-id'} error={errors.transactionId} required>
                    <input
                      id={prefix + '-transaction-id'}
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      maxLength={100}
                      placeholder="e.g. 1234567890"
                      value={passenger.transactionId}
                      onChange={changeDigits('transactionId', 100)}
                    />
                  </Field>
                )}
              </div>
            )}
          </>
        )}
      </div>

      <Field label="Remarks" htmlFor={prefix + '-remarks'} error={errors.remarks}>
        <textarea
          id={prefix + '-remarks'}
          rows={2}
          maxLength={500}
          placeholder="Optional notes / remarks"
          value={passenger.remarks || ''}
          onChange={(event) => onChange('remarks', event.target.value.slice(0, 500))}
        />
      </Field>
    </div>
  );
}
