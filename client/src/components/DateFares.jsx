import {
  FARE_PER_DAY,
  FARE_STATUSES,
  JOURNEYS,
  formatDate,
  formatFare,
  syncDateFares,
} from '../utils/passenger.js';

export default function DateFares({
  dates = [],
  fares = [],
  errors,
  onChange,
  idPrefix = 'date-fare',
  farePerDay = FARE_PER_DAY,
}) {
  const rows = syncDateFares(dates, fares);
  const pending = rows.filter((fare) => fare.fareStatus === 'Pending').length;
  const total = rows.reduce(
    (sum, fare) => (fare.fareStatus === 'Pending' ? sum : sum + (Number(fare.fareAmount) || 0)),
    0
  );
  const generalError = typeof errors === 'string' ? errors : errors?._;

  function update(date, patch) {
    const next = rows.map((fare) => (fare.date === date ? { ...fare, ...patch } : fare));
    onChange(syncDateFares(dates, next));
  }

  function handleJourney(date, journey) {
    update(date, { journey });
  }

  function handleStatus(date, status) {
    const patch = { fareStatus: status };
    if (status === 'Pending') {
      Object.assign(patch, { fareAmount: '', paymentDate: '', transactionId: '' });
    } else if (status !== 'Online') {
      patch.transactionId = '';
    }
    update(date, patch);
  }

  if (!rows.length) return null;

  return (
    <div className="date-fares">
      <div className="date-fare-summary">
        <span>{rows.length} journey {rows.length === 1 ? 'date' : 'dates'} · {pending} pending</span>
        <strong>{formatFare(total)} recorded</strong>
      </div>

      {generalError && <span className="field-error" role="alert">{generalError}</span>}

      <div className="date-fare-head" aria-hidden="true">
        <span>Journey date</span>
        <span>Journey</span>
        <span>Status</span>
        <span>Amount</span>
        <span>Payment date</span>
        <span>Transaction ID</span>
      </div>

      <div className="date-fare-list">
        {rows.map((fare, index) => {
          const rowErrors =
            errors && typeof errors === 'object' && !Array.isArray(errors)
              ? errors[fare.date] || {}
              : {};
          const isPending = fare.fareStatus === 'Pending';
          const showPayment = Boolean(fare.fareStatus) && !isPending;
          const showTransaction = fare.fareStatus === 'Online';
          const id = `${idPrefix}-${index}`;

          return (
            <div className={`date-fare-row ${isPending ? 'is-pending' : ''}`} key={fare.date}>
              <div className="date-fare-date">
                <span className="date-fare-day">Day {index + 1}</span>
                <strong>{formatDate(fare.date)}</strong>
              </div>

              <div className={`field ${rowErrors.journey ? 'has-error' : ''}`}>
                <label htmlFor={`${id}-journey`}>Journey</label>
                <select
                  id={`${id}-journey`}
                  value={fare.journey || 'Ground'}
                  onChange={(event) => handleJourney(fare.date, event.target.value)}
                  aria-invalid={Boolean(rowErrors.journey)}
                >
                  {JOURNEYS.map((journey) => (
                    <option key={journey} value={journey}>{journey}</option>
                  ))}
                </select>
                {rowErrors.journey && <span className="field-error" role="alert">{rowErrors.journey}</span>}
              </div>

              <div className={`field ${rowErrors.fareStatus ? 'has-error' : ''}`}>
                <label htmlFor={`${id}-status`}>Status</label>
                <select
                  id={`${id}-status`}
                  value={fare.fareStatus}
                  onChange={(event) => handleStatus(fare.date, event.target.value)}
                  aria-invalid={Boolean(rowErrors.fareStatus)}
                >
                  <option value="">Select</option>
                  {FARE_STATUSES.map((status) => (
                    <option key={status} value={status}>{status}</option>
                  ))}
                </select>
                {rowErrors.fareStatus && <span className="field-error" role="alert">{rowErrors.fareStatus}</span>}
              </div>

              <div className={`field ${isPending ? 'is-disabled' : ''} ${rowErrors.fareAmount ? 'has-error' : ''}`}>
                <label htmlFor={`${id}-amount`}>Amount</label>
                <input
                  id={`${id}-amount`}
                  type="number"
                  inputMode="decimal"
                  min="0"
                  step="0.01"
                  placeholder="0.00"
                  disabled={isPending}
                  value={fare.fareAmount}
                  onChange={(event) => update(fare.date, { fareAmount: event.target.value })}
                  aria-invalid={Boolean(rowErrors.fareAmount)}
                />
                {!isPending && (
                  <button
                    type="button"
                    className="fare-apply"
                    onClick={() => update(fare.date, { fareAmount: String(farePerDay) })}
                  >
                    Use {formatFare(farePerDay)}
                  </button>
                )}
                {rowErrors.fareAmount && <span className="field-error" role="alert">{rowErrors.fareAmount}</span>}
              </div>

              <div className={`field ${rowErrors.paymentDate ? 'has-error' : ''}`}>
                <label htmlFor={showPayment ? `${id}-payment` : undefined}>Payment date</label>
                {showPayment ? (
                  <input
                    id={`${id}-payment`}
                    type="date"
                    value={fare.paymentDate}
                    onChange={(event) => update(fare.date, { paymentDate: event.target.value })}
                    aria-invalid={Boolean(rowErrors.paymentDate)}
                  />
                ) : (
                  <span className="date-fare-na">—</span>
                )}
                {rowErrors.paymentDate && <span className="field-error" role="alert">{rowErrors.paymentDate}</span>}
              </div>

              <div className={`field ${rowErrors.transactionId ? 'has-error' : ''}`}>
                <label htmlFor={showTransaction ? `${id}-transaction` : undefined}>Transaction ID</label>
                {showTransaction ? (
                  <input
                    id={`${id}-transaction`}
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    maxLength={100}
                    placeholder="e.g. 1234567890"
                    value={fare.transactionId}
                    onChange={(event) =>
                      update(fare.date, {
                        transactionId: event.target.value.replace(/\D/g, '').slice(0, 100),
                      })
                    }
                    aria-invalid={Boolean(rowErrors.transactionId)}
                  />
                ) : (
                  <span className="date-fare-na">—</span>
                )}
                {rowErrors.transactionId && <span className="field-error" role="alert">{rowErrors.transactionId}</span>}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
