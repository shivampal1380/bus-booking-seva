import { useEffect, useMemo, useState } from 'react';
import { api } from '../api.js';
import { formatDate } from '../utils/passenger.js';

const METRICS = [
  { key: 'total', label: 'Total' },
  { key: 'stay', label: 'Stay' },
  { key: 'satsang', label: 'Satsang' },
  { key: 'sewadal', label: 'Sewadal' },
];

const METRIC_STYLES = {
  total: {
    bar: 'bg-primary',
    badge: 'bg-primary-soft text-primary-dark',
  },
  stay: {
    bar: 'bg-violet-600',
    badge: 'bg-violet-50 text-violet-700',
  },
  satsang: {
    bar: 'bg-teal-600',
    badge: 'bg-emerald-50 text-emerald-700',
  },
  sewadal: {
    bar: 'bg-amber-500',
    badge: 'bg-amber-50 text-amber-700',
  },
};

const MODE_ORDER = ['Single', 'Range', 'Multiple', 'Stay'];

const MODE_STYLES = {
  Single: { bar: 'bg-primary' },
  Range: { bar: 'bg-teal-600' },
  Multiple: { bar: 'bg-amber-500' },
  Stay: { bar: 'bg-violet-600' },
};

function dayParts(value) {
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(year, month - 1, day);
  return {
    day: String(day).padStart(2, '0'),
    month: date.toLocaleDateString('en-GB', { month: 'short' }),
  };
}

function StatCard({ label, value, hint }) {
  return (
    <div className="rounded-xl border border-line bg-surface p-4 shadow-sm">
      <span className="block text-[10px] font-bold uppercase tracking-wider text-muted">{label}</span>
      <strong className="mt-1 block text-2xl font-bold tracking-tight text-ink">{value}</strong>
      {hint && <span className="mt-1 block text-[11px] leading-snug text-muted">{hint}</span>}
    </div>
  );
}

function BreakdownChip({ label, value }) {
  return (
    <div className="rounded-lg border border-line bg-white px-3 py-2">
      <span className="block text-[10px] font-bold uppercase tracking-wider text-muted">{label}</span>
      <strong className="mt-0.5 block text-lg font-bold tabular-nums text-ink">{value}</strong>
    </div>
  );
}

export default function Dashboard({ eventKey, eventName }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [metric, setMetric] = useState('total');
  const [selectedDate, setSelectedDate] = useState('');
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    if (!eventKey) return undefined;
    let active = true;
    setLoading(true);
    api.getRegistrationStats(eventKey)
      .then((result) => {
        if (!active) return;
        setData(result);
        setError('');
        setSelectedDate((current) =>
          result.dates.some((row) => row.date === current) ? current : ''
        );
      })
      .catch((err) => {
        if (active) setError(err.message || 'Unable to load dashboard data.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [eventKey, reloadKey]);

  const dates = data?.dates || [];
  const totals = data?.totals;
  const modeCounts = useMemo(
    () => Object.fromEntries((data?.modes || []).map((row) => [row.mode, row.count])),
    [data]
  );
  const maxValue = useMemo(
    () => Math.max(1, ...dates.map((row) => row[metric] || 0)),
    [dates, metric]
  );
  const selected = dates.find((row) => row.date === selectedDate) || null;
  const metricLabel = METRICS.find((item) => item.key === metric)?.label || 'Total';

  function toggleDate(date) {
    setSelectedDate((current) => (current === date ? '' : date));
  }

  return (
    <section className="rounded-xl border border-line bg-surface p-5 shadow-sm">
      <div className="flex flex-col gap-3 border-b border-line pb-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <span className="text-[10px] font-bold uppercase tracking-wider text-primary">Overview</span>
          <h2 className="mt-1 text-lg font-bold tracking-tight text-ink">Registrations by journey date</h2>
          <p className="mt-1 text-xs leading-relaxed text-muted">
            How many passengers are registered for each journey date in {eventName}.
          </p>
        </div>
        <button
          type="button"
          className="inline-flex items-center justify-center gap-1.5 self-start rounded-lg border border-line-strong bg-white px-3 py-1.5 text-xs font-semibold text-ink transition hover:border-primary hover:bg-primary-soft hover:text-primary disabled:opacity-60"
          onClick={() => setReloadKey((value) => value + 1)}
          disabled={loading}
        >
          <span aria-hidden="true">↻</span>
          {loading ? 'Refreshing…' : 'Refresh'}
        </button>
      </div>

      {error && (
        <div className="mt-4 rounded-lg border border-red-200 bg-danger-soft px-4 py-3 text-xs font-semibold text-red-700" role="alert">
          {error}
        </div>
      )}

      {loading && !data ? (
        <p className="py-12 text-center text-xs text-muted">Loading dashboard…</p>
      ) : dates.length === 0 ? (
        <div className="py-12 text-center">
          <p className="text-sm font-semibold text-ink">No journey dates yet</p>
          <p className="mt-1 text-xs text-muted">
            Register a passenger with a journey date to see the dashboard fill up.
          </p>
        </div>
      ) : (
        <>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
            <StatCard
              label="Passengers"
              value={totals.passengers}
              hint="Unique passengers in this event"
            />
            <StatCard
              label="Stay journeys"
              value={totals.stayJourneys ?? 0}
              hint="Flat-fare passengers, counted on each stay date"
            />
            <StatCard
              label="Journey dates"
              value={totals.dates}
              hint="Dates with at least one registration"
            />
            <StatCard
              label="Date registrations"
              value={totals.registrations}
              hint="Total passenger-date entries"
            />
            <StatCard
              label="Busiest date"
              value={totals.peakDate ? formatDate(totals.peakDate) : '—'}
              hint={totals.peakDate ? `${totals.peakCount} registrations` : 'No registrations yet'}
            />
          </div>

          <div className="mt-5 rounded-xl border border-line bg-canvas/60 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-ink">Journey type mix</h3>
                <p className="text-[11px] text-muted">Passengers grouped by how they booked their journey.</p>
              </div>
              <span className="inline-flex items-center rounded-full bg-violet-50 px-2.5 py-1 text-[11px] font-bold text-violet-700">
                {totals.stayJourneys ?? 0} Stay
              </span>
            </div>
            <div className="mt-3 grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
              {MODE_ORDER.map((mode) => {
                const count = modeCounts[mode] || 0;
                const pct = totals.passengers
                  ? Math.round((count / totals.passengers) * 100)
                  : 0;
                return (
                  <div key={mode} className="rounded-lg border border-line bg-white px-3 py-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-muted">{mode}</span>
                      <strong className="text-sm font-bold tabular-nums text-ink">{count}</strong>
                    </div>
                    <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-100">
                      <div
                        className={`h-full rounded-full ${MODE_STYLES[mode].bar}`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <span className="mt-1 block text-[10px] font-semibold text-muted">
                      {pct}% of passengers
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="mt-5 rounded-xl border border-line bg-canvas/60 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-ink">Daily registrations</h3>
                <p className="text-[11px] text-muted">Select a bar to highlight and inspect that date.</p>
              </div>
              <div className="inline-flex rounded-lg border border-line bg-white p-0.5" role="group" aria-label="Chart metric">
                {METRICS.map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition ${
                      metric === item.key
                        ? 'bg-primary text-white shadow-sm'
                        : 'text-muted hover:bg-primary-soft hover:text-primary'
                    }`}
                    onClick={() => setMetric(item.key)}
                    aria-pressed={metric === item.key}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-4 overflow-x-auto pb-1">
              <div className="flex min-w-full items-end gap-2">
                {dates.map((row) => {
                  const value = row[metric] || 0;
                  const heightPct = value > 0 ? Math.max(8, Math.round((value / maxValue) * 100)) : 3;
                  const parts = dayParts(row.date);
                  const active = selectedDate === row.date;
                  return (
                    <div key={row.date} className="flex w-14 shrink-0 flex-col items-center">
                      <span className="mb-1 text-[11px] font-bold tabular-nums text-ink">{value}</span>
                      <div className="flex h-40 w-full items-end justify-center">
                        <button
                          type="button"
                          onClick={() => toggleDate(row.date)}
                          className={`w-8 rounded-t-md transition-all duration-200 ${
                            value > 0 ? METRIC_STYLES[metric].bar : 'bg-slate-200'
                          } ${active ? 'ring-2 ring-primary ring-offset-2' : 'hover:opacity-80'}`}
                          style={{ height: `${heightPct}%` }}
                          title={`${formatDate(row.date)} — ${value} ${metricLabel.toLowerCase()} registration${value === 1 ? '' : 's'}`}
                          aria-label={`${formatDate(row.date)}: ${value} ${metricLabel.toLowerCase()} registration${value === 1 ? '' : 's'}`}
                          aria-pressed={active}
                        />
                      </div>
                      <span className={`mt-2 text-[10px] font-semibold ${active ? 'text-primary' : 'text-ink'}`}>
                        {parts.day}
                      </span>
                      <span className="text-[9px] uppercase tracking-wide text-muted">{parts.month}</span>
                    </div>
                  );
                })}
              </div>
            </div>

            {selected ? (
              <div className="mt-4 rounded-lg border border-line bg-white p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="block text-[10px] font-bold uppercase tracking-wider text-muted">Selected date</span>
                    <strong className="mt-0.5 block text-base font-bold text-ink">{formatDate(selected.date)}</strong>
                  </div>
                  <span className={`inline-flex items-center rounded-full px-2.5 py-1 text-[11px] font-bold ${METRIC_STYLES.total.badge}`}>
                    {selected.total} registration{selected.total === 1 ? '' : 's'}
                  </span>
                </div>
                <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-5">
                  <BreakdownChip label="Satsang" value={selected.satsang} />
                  <BreakdownChip label="Sewadal" value={selected.sewadal} />
                  <BreakdownChip label="Stay" value={selected.stay} />
                  <BreakdownChip label="Male" value={selected.male} />
                  <BreakdownChip label="Female" value={selected.female} />
                </div>
              </div>
            ) : (
              <p className="mt-4 rounded-lg border border-dashed border-line bg-white px-4 py-3 text-xs text-muted">
                Select a bar above to see the registration breakdown for that journey date.
              </p>
            )}
          </div>

          <div className="mt-5 overflow-x-auto rounded-xl border border-line">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="bg-canvas text-left text-[10px] font-bold uppercase tracking-wider text-muted">
                  <th className="px-3 py-2.5">Journey date</th>
                  <th className="px-3 py-2.5 text-right">Total</th>
                  <th className="px-3 py-2.5 text-right">Stay</th>
                  <th className="px-3 py-2.5 text-right">Satsang</th>
                  <th className="px-3 py-2.5 text-right">Sewadal</th>
                  <th className="hidden px-3 py-2.5 text-right sm:table-cell">Male</th>
                  <th className="hidden px-3 py-2.5 text-right sm:table-cell">Female</th>
                </tr>
              </thead>
              <tbody>
                {dates.map((row) => {
                  const active = selectedDate === row.date;
                  return (
                    <tr
                      key={row.date}
                      className={`border-t border-line transition ${active ? 'bg-primary-soft' : 'hover:bg-canvas'}`}
                    >
                      <td className="px-3 py-2">
                        <button
                          type="button"
                          className={`font-semibold ${active ? 'text-primary-dark' : 'text-ink'} hover:text-primary`}
                          onClick={() => toggleDate(row.date)}
                        >
                          {formatDate(row.date)}
                        </button>
                      </td>
                      <td className="px-3 py-2 text-right font-bold tabular-nums text-ink">{row.total}</td>
                      <td className="px-3 py-2 text-right tabular-nums font-semibold text-violet-700">{row.stay}</td>
                      <td className="px-3 py-2 text-right tabular-nums text-muted">{row.satsang}</td>
                      <td className="px-3 py-2 text-right tabular-nums text-muted">{row.sewadal}</td>
                      <td className="hidden px-3 py-2 text-right tabular-nums text-muted sm:table-cell">{row.male}</td>
                      <td className="hidden px-3 py-2 text-right tabular-nums text-muted sm:table-cell">{row.female}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}
