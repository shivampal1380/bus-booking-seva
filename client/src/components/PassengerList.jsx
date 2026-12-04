import { memo, useEffect, useRef } from 'react';
import { describeJourney, formatDate } from '../utils/passenger.js';

const money = (value) =>
  value === null || value === undefined || value === '' ? '—' : `₹${Number(value).toFixed(2)}`;

const BADGE = 'inline-flex items-center rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold whitespace-nowrap text-slate-600';

const ACTION_BUTTON =
  'inline-flex flex-1 items-center justify-center rounded-lg border border-line-strong bg-white px-2.5 py-1 text-xs font-semibold text-ink transition hover:border-primary hover:bg-primary-soft hover:text-primary disabled:opacity-60 sm:flex-none';

const DELETE_BUTTON =
  'inline-flex flex-1 items-center justify-center rounded-lg border border-red-200 bg-white px-2.5 py-1 text-xs font-semibold text-danger transition hover:border-danger hover:bg-danger-soft hover:text-red-700 disabled:opacity-60 sm:flex-none';

const FARE_STYLES = {
  Cash: 'bg-emerald-50 text-success',
  Online: 'bg-primary-soft text-blue-700',
  Partial: 'bg-warning-soft text-warning',
  Pending: 'bg-danger-soft text-red-700',
};

const FIELD_LABEL = 'block text-[10px] font-bold uppercase tracking-wider text-muted';
const FIELD_VALUE = 'mt-1 block break-words text-[13px] font-semibold leading-snug text-ink';

function fareSummary(passenger) {
  const fares = Array.isArray(passenger.dateFares) ? passenger.dateFares : [];
  if (!fares.length) return null;

  const paid = fares.filter((fare) => fare.fareStatus !== 'Pending').length;
  const total = fares.reduce(
    (sum, fare) => (fare.fareStatus === 'Pending' ? sum : sum + (Number(fare.fareAmount) || 0)),
    0
  );

  return { fares, paid, pending: fares.length - paid, total };
}

function FareStatus({ status }) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold whitespace-nowrap ${
        FARE_STYLES[status] || 'bg-slate-100 text-slate-500'
      }`}
    >
      <span className="size-1.5 rounded-full bg-current" aria-hidden="true" />
      {status || '—'}
    </span>
  );
}

function PaymentMeta({ fare, className = '' }) {
  const parts = [];
  if (fare.paymentDate) parts.push(`Paid ${formatDate(fare.paymentDate)}`);
  if (fare.transactionId) parts.push(`Txn ${fare.transactionId}`);
  if (!parts.length) return null;

  return <span className={`text-[10px] leading-relaxed text-muted ${className}`}>{parts.join(' · ')}</span>;
}

function FareDetails({ passenger }) {
  const summary = fareSummary(passenger);

  if (!summary) {
    return (
      <div className="mt-1.5">
        <div className="flex flex-wrap items-center gap-2">
          <FareStatus status={passenger.fareStatus} />
          <strong className="text-sm font-bold text-ink">{money(passenger.fareAmount)}</strong>
        </div>
        <PaymentMeta fare={passenger} className="mt-1 block" />
      </div>
    );
  }

  return (
    <div className="mt-1.5">
      <div className="flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center rounded-full bg-warning-soft px-2 py-0.5 text-[10px] font-bold whitespace-nowrap text-warning">
          Per date
        </span>
        <strong className="text-sm font-bold text-ink">{money(summary.total)}</strong>
        <span className="text-[10.5px] text-muted">
          {summary.fares.length} dates · {summary.paid} received · {summary.pending} pending
        </span>
      </div>

      <div className="mt-2 flex flex-col gap-2 border-t border-dashed border-line pt-2">
        {summary.fares.map((fare) => (
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px]" key={fare.date}>
            <span className="font-semibold text-ink">{formatDate(fare.date)}</span>
            <FareStatus status={fare.fareStatus} />
            <strong className="ml-auto whitespace-nowrap text-[11.5px] text-ink">
              {fare.fareStatus === 'Pending' ? '—' : money(fare.fareAmount)}
            </strong>
            <PaymentMeta fare={fare} className="basis-full" />
          </div>
        ))}
      </div>
    </div>
  );
}

const PassengerRecord = memo(function PassengerRecord({
  passenger,
  index,
  editing,
  canEdit,
  onEdit,
  onDelete,
}) {
  return (
    <article
      className={`rounded-xl border p-3.5 transition ${
        editing ? 'border-primary bg-primary-soft' : 'border-line bg-white hover:border-line-strong'
      }`}
    >
      <div className="flex flex-col gap-3 border-b border-line pb-2.5 sm:flex-row sm:flex-wrap sm:items-start sm:justify-between">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="grid size-9 shrink-0 place-items-center rounded-[10px] bg-primary-soft text-sm font-bold text-primary-dark">
            {passenger.name?.trim().slice(0, 1).toUpperCase() || '?'}
          </span>
          <div className="min-w-0">
            <h3 className="break-words text-sm font-bold leading-snug text-ink">{passenger.name}</h3>
            <div className="mt-1 flex flex-wrap items-center gap-1.5">
              {passenger.gender && <span className={BADGE}>{passenger.gender}</span>}
              {passenger.passengerType && <span className={BADGE}>{passenger.passengerType}</span>}
              <span className="text-[10px] text-muted">Record {index + 1}</span>
            </div>
          </div>
        </div>

        {canEdit && (
          <div className="flex w-full shrink-0 gap-1.5 print:hidden sm:w-auto">
            <button type="button" className={ACTION_BUTTON} onClick={() => onEdit(passenger)}>
              Edit
            </button>
            <button type="button" className={DELETE_BUTTON} onClick={() => onDelete(passenger)}>
              Delete
            </button>
          </div>
        )}
      </div>

      <div className="mt-3 grid gap-3 sm:grid-cols-2 sm:gap-x-4">
        <div>
          <span className={FIELD_LABEL}>Contact</span>
          <strong className={`${FIELD_VALUE} tabular-nums`}>{passenger.contact || '—'}</strong>
        </div>

        <div>
          <span className={FIELD_LABEL}>Area</span>
          <strong className={FIELD_VALUE}>{passenger.area || '—'}</strong>
        </div>

        <div className="sm:col-span-2">
          <span className={FIELD_LABEL}>Journey</span>
          <div className="mt-1 flex flex-wrap items-center gap-1.5">
            <span className={BADGE}>{passenger.journeyMode}</span>
            <strong className="min-w-0 break-words text-[13px] font-semibold leading-snug text-ink">
              {describeJourney(passenger.journeyMode, passenger.journeyDates)}
            </strong>
          </div>
        </div>

        <div className="sm:col-span-2">
          <span className={FIELD_LABEL}>Fare &amp; payment</span>
          <FareDetails passenger={passenger} />
        </div>
      </div>
    </article>
  );
});

export default function PassengerList({
  passengers,
  loading,
  loadingMore = false,
  hasMore = false,
  total = null,
  onLoadMore,
  onEdit,
  onDelete,
  editingId,
  canEdit = false,
  eventName = 'Advance Sewa',
}) {
  const sentinelRef = useRef(null);
  const loadMoreRef = useRef(onLoadMore);

  useEffect(() => {
    loadMoreRef.current = onLoadMore;
  }, [onLoadMore]);

  useEffect(() => {
    if (!hasMore || loading || loadingMore) return undefined;
    const node = sentinelRef.current;
    if (!node || typeof IntersectionObserver === 'undefined') return undefined;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) loadMoreRef.current?.();
      },
      { rootMargin: '280px 0px' }
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, [hasMore, loading, loadingMore]);

  const countLabel = loading
    ? 'Loading…'
    : total !== null && total > passengers.length
      ? `${passengers.length} of ${total} records in ${eventName}.`
      : `${passengers.length} record${passengers.length === 1 ? '' : 's'} in ${eventName}.`;

  return (
    <section className="rounded-xl border border-line bg-surface p-5 shadow-sm">
      <div className="mb-4 flex items-start justify-between gap-3 border-b border-line pb-3.5">
        <div>
          <h2 className="text-base font-bold tracking-tight text-ink">Saved passengers</h2>
          <p className="mt-1 text-xs leading-relaxed text-muted">{countLabel}</p>
        </div>
        <span className="inline-flex h-8 min-w-8 items-center justify-center rounded-lg bg-primary-soft px-2 text-xs font-bold text-primary-dark">
          {passengers.length}
        </span>
      </div>

      {loading ? (
        <p className="py-10 text-center text-xs text-muted">Loading passengers…</p>
      ) : passengers.length === 0 ? (
        <p className="py-10 text-center text-xs text-muted">No passengers saved yet.</p>
      ) : (
        <div className="flex flex-col gap-3">
          {passengers.map((passenger, index) => (
            <PassengerRecord
              key={passenger.id}
              passenger={passenger}
              index={index}
              editing={editingId === passenger.id}
              canEdit={canEdit}
              onEdit={onEdit}
              onDelete={onDelete}
            />
          ))}
          <div ref={sentinelRef} aria-hidden="true" className="h-1 w-full" />
        </div>
      )}

      {!loading && hasMore && (
        <div className="mt-3 flex justify-center">
          {loadingMore ? (
            <span className="py-1 text-xs text-muted">Loading more passengers…</span>
          ) : (
            <button
              type="button"
              className="inline-flex items-center justify-center rounded-lg border border-line-strong bg-white px-4 py-2 text-xs font-semibold text-ink transition hover:border-primary hover:bg-primary-soft hover:text-primary"
              onClick={() => onLoadMore?.()}
            >
              Load more passengers
            </button>
          )}
        </div>
      )}

      {!loading && !hasMore && passengers.length > 0 && (
        <p className="mt-3 text-center text-[11px] text-muted">All records loaded.</p>
      )}
    </section>
  );
}
