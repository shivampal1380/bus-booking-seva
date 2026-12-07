import { useEffect, useState } from 'react';
import { formatFare } from '../utils/passenger.js';

const INPUT_CLASS =
  'w-full rounded-lg border border-line-strong bg-surface px-3 py-2 text-sm text-ink outline-none transition focus:border-primary focus:ring-3 focus:ring-primary/15 disabled:bg-slate-100 disabled:text-muted';

function toAmount(value) {
  const trimmed = String(value).trim();
  if (!trimmed) return null;
  const amount = Number(trimmed);
  if (!Number.isFinite(amount) || amount <= 0) return null;
  return amount;
}

export default function FareConfig({
  farePerDay = 190,
  stayFare = 180,
  loading = false,
  error = '',
  eventName = 'Advance Sewa',
  onSave,
}) {
  const [value, setValue] = useState(String(farePerDay));
  const [stayValue, setStayValue] = useState(String(stayFare));
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setValue(String(farePerDay));
  }, [farePerDay]);

  useEffect(() => {
    setStayValue(String(stayFare));
  }, [stayFare]);

  async function handleSubmit(event) {
    event.preventDefault();
    const amount = toAmount(value);
    const stayAmount = toAmount(stayValue);

    if (amount === null) {
      setFormError('Enter a fare per day greater than 0.');
      return;
    }

    if (stayAmount === null) {
      setFormError('Enter a stay fare greater than 0.');
      return;
    }

    setSaving(true);
    setFormError('');
    try {
      const failure = await onSave(amount, stayAmount);
      if (failure) {
        setFormError(failure);
      } else {
        setValue(String(amount));
        setStayValue(String(stayAmount));
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="max-w-xl rounded-xl border border-line bg-surface p-4 shadow-sm">
      <div className="mb-3 flex items-start justify-between gap-3 border-b border-line pb-3">
        <div>
          <h2 className="text-base font-bold tracking-tight text-ink">Fare configuration</h2>
          <p className="mt-0.5 text-xs leading-relaxed text-muted">
            Per-day and flat stay fare for {eventName}.
          </p>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1">
          <span className="inline-flex items-center rounded-lg bg-primary-soft px-2.5 py-1 text-xs font-bold text-primary-dark">
            {formatFare(farePerDay)}/day
          </span>
          <span className="inline-flex items-center rounded-lg bg-emerald-50 px-2.5 py-1 text-xs font-bold text-success">
            {formatFare(stayFare)} stay
          </span>
        </div>
      </div>

      {error && (
        <div className="mb-3 rounded-lg border border-red-200 bg-danger-soft px-3 py-2 text-xs text-red-700">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit}>
        <div className="flex flex-col gap-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="min-w-0">
              <label htmlFor="fare-per-day" className="block text-xs font-semibold text-slate-700">
                Fare per day
              </label>
              <div className="relative mt-1.5">
                <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-sm font-semibold text-muted">
                  ₹
                </span>
                <input
                  id="fare-per-day"
                  type="number"
                  min="0.01"
                  step="0.01"
                  inputMode="decimal"
                  className={`${INPUT_CLASS} fare-config-input tabular-nums`}
                  value={value}
                  onChange={(event) => {
                    setValue(event.target.value);
                    setFormError('');
                  }}
                  disabled={loading || saving}
                />
              </div>
            </div>

            <div className="min-w-0">
              <label htmlFor="stay-fare" className="block text-xs font-semibold text-slate-700">
                Stay fare (flat)
              </label>
              <div className="relative mt-1.5">
                <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-sm font-semibold text-muted">
                  ₹
                </span>
                <input
                  id="stay-fare"
                  type="number"
                  min="0.01"
                  step="0.01"
                  inputMode="decimal"
                  className={`${INPUT_CLASS} fare-config-input tabular-nums`}
                  value={stayValue}
                  onChange={(event) => {
                    setStayValue(event.target.value);
                    setFormError('');
                  }}
                  disabled={loading || saving}
                />
              </div>
            </div>
          </div>

          <button
            type="submit"
            className="inline-flex w-full shrink-0 items-center justify-center rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-primary-dark disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto sm:self-end"
            disabled={loading || saving}
          >
            {saving ? 'Saving…' : 'Save fares'}
          </button>
        </div>

        <p className="mt-2 text-[11px] leading-relaxed text-muted">
          Stay bookings pay the flat stay fare once for the whole stay. Guidance only — passenger
          fare amounts are never auto-filled.
        </p>
        {formError && (
          <span className="mt-1.5 flex items-center gap-1 text-[11px] font-semibold text-danger" role="alert">
            <span className="grid size-3.5 place-items-center rounded-full bg-danger text-[9px] font-bold text-white">!</span>
            {formError}
          </span>
        )}
      </form>

      <p className="mt-2 rounded-lg bg-slate-50 px-3 py-1.5 text-[11px] leading-relaxed text-muted">
        Existing registrations keep their entered fare amounts.
      </p>
    </section>
  );
}
