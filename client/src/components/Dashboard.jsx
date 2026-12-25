import { useEffect, useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  LineChart,
  Line,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  AreaChart,
  Area,
} from 'recharts';
import {
  Users,
  Wallet,
  CalendarDays,
  AlertCircle,
  TrendingUp,
  Search,
  RotateCcw,
  Download,
  Eye,
  UserCheck,
  BedDouble,
  X,
  RefreshCw,
} from 'lucide-react';
import { api } from '../api.js';
import {
  formatDate,
  GENDERS,
  isValidDate,
  JOURNEYS,
  JOURNEY_MODES,
  STAY_DATE_PRESETS,
} from '../utils/passenger.js';

const COLORS = {
  Satsang: '#3978F6',
  Sewadal: '#10A579',
  Male: '#3978F6',
  Female: '#EC4899',
  Other: '#8B5CF6',
  Cash: '#10A579',
  Online: '#3978F6',
  Pending: '#EF5350',
  Partial: '#E9A23B',
  Single: '#3978F6',
  'Multiple / Range': '#10A579',
  Stay: '#8B5CF6',
};

const FARE_STATUSES = ['Cash', 'Online', 'Pending', 'Partial'];

function formatShortDate(value) {
  if (!isValidDate(value)) return '—';
  const [year, month, day] = value.split('-').map(Number);
  return new Date(year, month - 1, day).toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
  });
}

function formatDayMonth(value) {
  return formatShortDate(value);
}

// Chip labels use the day-month-year form, e.g. 31-Dec-2026.
function formatChipDate(value) {
  if (!isValidDate(value)) return '—';
  return formatDate(value).replace(/\s+/g, '-');
}

function formatMoney(amount) {
  return `₹${Number(amount || 0).toLocaleString('en-IN')}`;
}

function compactJourneyLabel(mode, dates = []) {
  if (!dates.length) return '—';
  if (dates.length === 1) return formatDayMonth(dates[0]);
  if (mode === 'Range' || mode === 'Stay') {
    return `${formatDayMonth(dates[0])} – ${formatDayMonth(dates[dates.length - 1])}`;
  }
  return dates.map(formatDayMonth).join(', ');
}

function fareForDate(passenger, date) {
  const fare = (Array.isArray(passenger.dateFares) ? passenger.dateFares : []).find(
    (item) => item.date === date
  );
  return (
    fare || {
      journey: passenger.journey,
      fareStatus: passenger.fareStatus,
      fareAmount: passenger.fareAmount,
      paymentDate: passenger.paymentDate,
      transactionId: passenger.transactionId,
    }
  );
}

// One row per journey date for Single/Range/Multiple, and one flat row per
// Stay so its single fare is never counted once per stay date.
function buildExplorerRows(passengers) {
  return passengers.flatMap((passenger) => {
    const dates = (passenger.journeyDates || []).slice().sort();
    if (!dates.length) return [];

    if (passenger.journeyMode === 'Stay') {
      return [
        {
          key: `${passenger.id}-stay`,
          passengerId: passenger.id,
          date: dates[0],
          dates,
          name: passenger.name,
          type: passenger.passengerType,
          gender: passenger.gender,
          contact: passenger.contact,
          area: passenger.area,
          journeyMode: passenger.journeyMode,
          journeyLabel: compactJourneyLabel(passenger.journeyMode, dates),
          journey: passenger.journey || 'Ground',
          status: passenger.fareStatus || 'Pending',
          amount: Number(passenger.fareAmount) || 0,
          paymentDate: passenger.paymentDate || '',
          transactionId: passenger.transactionId || '',
        },
      ];
    }

    return dates.map((date) => {
      const fare = fareForDate(passenger, date);
      return {
        key: `${passenger.id}-${date}`,
        passengerId: passenger.id,
        date,
        dates: [date],
        name: passenger.name,
        type: passenger.passengerType,
        gender: passenger.gender,
        contact: passenger.contact,
        area: passenger.area,
        journeyMode: passenger.journeyMode,
        journeyLabel: compactJourneyLabel(passenger.journeyMode, passenger.journeyDates || []),
        journey: fare.journey || 'Ground',
        status: fare.fareStatus || 'Pending',
        amount: Number(fare.fareAmount) || 0,
        paymentDate: fare.paymentDate || '',
        transactionId: fare.transactionId || '',
      };
    });
  });
}

function journeyDateLabel(row) {
  const dates = row.dates || [];
  if (row.journeyMode !== 'Stay' || dates.length <= 1) return formatDate(row.date);
  return `${formatDayMonth(dates[0])} → ${formatDayMonth(dates[dates.length - 1])}`;
}

function SectionTitle({ title, subtitle, action }) {
  return (
    <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
      <div>
        <h3 className="font-bold text-ink">{title}</h3>
        <p className="mt-1 text-xs text-muted">{subtitle}</p>
      </div>
      {action}
    </div>
  );
}

function MetricCard({ title, value, subtitle, icon: Icon, color, bg }) {
  return (
    <div className="rounded-2xl border border-line bg-white p-5 transition-all duration-200 hover:-translate-y-1 hover:shadow-lg">
      <div className="flex items-center justify-between">
        <span className="text-sm text-muted">{title}</span>
        <div className={`rounded-xl p-2.5 ${bg}`}>
          <Icon size={20} className={color} />
        </div>
      </div>
      <h2 className="mt-4 text-2xl font-bold text-ink">{value}</h2>
      <p className="mt-1 text-xs text-muted">{subtitle}</p>
    </div>
  );
}

function PaymentBadge({ status }) {
  const styles = {
    Cash: 'bg-emerald-50 text-emerald-700',
    Online: 'bg-blue-50 text-blue-700',
    Pending: 'bg-red-50 text-red-600',
    Partial: 'bg-amber-50 text-amber-700',
  };

  return (
    <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${styles[status] || 'bg-slate-100 text-slate-600'}`}>
      {status || '—'}
    </span>
  );
}

export default function Dashboard({ eventKey, eventName }) {
  const [passengers, setPassengers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);

  const [selectedDate, setSelectedDate] = useState('All');
  const [selectedArea, setSelectedArea] = useState('All');
  const [selectedType, setSelectedType] = useState('All');
  const [selectedGender, setSelectedGender] = useState('All');
  const [selectedJourneyMode, setSelectedJourneyMode] = useState('All');
  const [selectedJourney, setSelectedJourney] = useState('All');
  const [selectedStatus, setSelectedStatus] = useState('All');
  const [scope, setScope] = useState('All');
  const [search, setSearch] = useState('');
  const [chartMode, setChartMode] = useState('bar');
  const [selectedRow, setSelectedRow] = useState(null);

  useEffect(() => {
    if (!eventKey) return undefined;
    let active = true;
    setLoading(true);
    api.listAllPassengers(eventKey)
      .then((data) => {
        if (!active) return;
        setPassengers(data.passengers || []);
        setError('');
      })
      .catch((err) => {
        if (active) setError(err.message || 'Unable to load dashboard data.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [eventKey, reloadKey]);

  const rows = useMemo(() => buildExplorerRows(passengers), [passengers]);

  const allDates = useMemo(
    () => [...new Set(rows.flatMap((row) => row.dates))].sort(),
    [rows]
  );

  const areaOptions = useMemo(
    () => [...new Set(rows.map((row) => row.area).filter(Boolean))].sort(),
    [rows]
  );

  // Dates covered by Stay passengers, used for the "Stay (31 Dec – 03 Jan)" chip.
  const stayDates = useMemo(
    () => [...new Set(rows.filter((row) => row.journeyMode === 'Stay').flatMap((row) => row.dates))].sort(),
    [rows]
  );

  const stayWindow = useMemo(() => {
    if (!stayDates.length) return null;
    const preset = STAY_DATE_PRESETS[eventKey];
    if (preset) return { start: preset.start, end: preset.end, dates: stayDates };
    return { start: stayDates[0], end: stayDates[stayDates.length - 1], dates: stayDates };
  }, [eventKey, stayDates]);

  // Everything except the selected heatmap/timeline date. The date charts and
  // heatmap use this so selecting one day does not zero out every other day.
  const baseRows = useMemo(() => {
    const query = search.trim().toLowerCase();
    return rows.filter((row) => {
      const matchesScope =
        scope === 'All'
          ? true
          : scope === 'stay'
            ? row.journeyMode === 'Stay'
            : // Single-date chips are date-based filters, so Stay passengers are
              // excluded here; use the Stay chip to see them.
              row.journeyMode !== 'Stay' && row.dates.includes(scope);
      const matchesArea = selectedArea === 'All' || row.area === selectedArea;
      const matchesType = selectedType === 'All' || row.type === selectedType;
      const matchesGender = selectedGender === 'All' || row.gender === selectedGender;
      const matchesJourneyMode =
        selectedJourneyMode === 'All' || row.journeyMode === selectedJourneyMode;
      const matchesJourney = selectedJourney === 'All' || row.journey === selectedJourney;
      const matchesStatus = selectedStatus === 'All' || row.status === selectedStatus;
      const matchesSearch =
        !query ||
        row.name.toLowerCase().includes(query) ||
        String(row.contact).includes(query) ||
        String(row.transactionId || '').toLowerCase().includes(query);
      return (
        matchesScope &&
        matchesArea &&
        matchesType &&
        matchesGender &&
        matchesJourneyMode &&
        matchesJourney &&
        matchesStatus &&
        matchesSearch
      );
    });
  }, [
    rows,
    scope,
    selectedArea,
    selectedType,
    selectedGender,
    selectedJourneyMode,
    selectedJourney,
    selectedStatus,
    search,
  ]);

  const filteredRows = useMemo(
    () => baseRows.filter((row) => selectedDate === 'All' || row.dates.includes(selectedDate)),
    [baseRows, selectedDate]
  );

  const scopeDates = useMemo(() => {
    if (scope === 'All') return allDates;
    if (scope === 'stay') return stayWindow?.dates?.length ? stayWindow.dates : stayDates;
    return allDates.filter((date) => date === scope);
  }, [allDates, scope, stayDates, stayWindow]);

  // Counts Stay passengers on every date of their stay.
  const chartRows = useMemo(
    () =>
      baseRows.flatMap((row) => {
        let dates = row.dates;
        if (scope !== 'All' && scope !== 'stay') dates = dates.filter((date) => date === scope);
        return dates.map((date) => ({ ...row, date }));
      }),
    [baseRows, scope]
  );

  const dailyData = useMemo(
    () =>
      scopeDates.map((date) => {
        const dayRows = chartRows.filter((row) => row.date === date);
        const fareRows = baseRows.filter((row) => row.date === date);
        return {
          date: formatShortDate(date),
          fullDate: date,
          Passengers: dayRows.length,
          Satsang: dayRows.filter((row) => row.type === 'Satsang').length,
          Sewadal: dayRows.filter((row) => row.type === 'Sewadal').length,
          Stay: dayRows.filter((row) => row.journeyMode === 'Stay').length,
          Fare: fareRows.reduce((sum, row) => sum + row.amount, 0),
          Pending: dayRows.filter((row) => row.status === 'Pending').length,
        };
      }),
    [scopeDates, chartRows, baseRows]
  );

  const typeData = [
    { name: 'Satsang', value: filteredRows.filter((row) => row.type === 'Satsang').length },
    { name: 'Sewadal', value: filteredRows.filter((row) => row.type === 'Sewadal').length },
  ];

  const genderData = GENDERS.map((gender) => ({
    name: gender,
    value: filteredRows.filter((row) => row.gender === gender).length,
  }));

  const areaData = areaOptions.map((area) => ({
    area,
    passengers: filteredRows.filter((row) => row.area === area).length,
  }));

  const paymentData = FARE_STATUSES.map((status) => ({
    name: status,
    value: filteredRows.filter((row) => row.status === status).length,
    fill: COLORS[status],
  }));

  // Keep cells and slices in sync: Recharts assigns colours by position, so a
  // zero-value status left in the cell list would shift every following colour.
  const activePaymentData = paymentData.filter((item) => item.value > 0);

  const bookingPattern = useMemo(() => {
    const modes = new Map();
    filteredRows.forEach((row) => {
      if (!modes.has(row.passengerId)) modes.set(row.passengerId, row.journeyMode);
    });
    const values = [...modes.values()];
    return [
      { name: 'Single', value: values.filter((mode) => mode === 'Single').length },
      { name: 'Multiple / Range', value: values.filter((mode) => mode === 'Range' || mode === 'Multiple').length },
      { name: 'Stay', value: values.filter((mode) => mode === 'Stay').length },
    ];
  }, [filteredRows]);

  const totalRecords = filteredRows.length;
  const uniquePassengers = new Set(filteredRows.map((row) => row.passengerId)).size;
  const stayJourneys = new Set(
    filteredRows.filter((row) => row.journeyMode === 'Stay').map((row) => row.passengerId)
  ).size;
  const totalFare = filteredRows.reduce((sum, row) => sum + row.amount, 0);
  const pendingCount = filteredRows.filter((row) => row.status === 'Pending').length;

  // The movement chart plots Satsang + Sewadal only, so the peak note follows
  // the same volume instead of the Stay-inclusive passenger total.
  const chartVolume = (row) => (row.Satsang || 0) + (row.Sewadal || 0);
  const peak = dailyData.reduce(
    (best, row) => (!best || chartVolume(row) > chartVolume(best) ? row : best),
    null
  );

  const activeFilters =
    selectedDate !== 'All' ||
    selectedArea !== 'All' ||
    selectedType !== 'All' ||
    selectedGender !== 'All' ||
    selectedJourneyMode !== 'All' ||
    selectedJourney !== 'All' ||
    selectedStatus !== 'All' ||
    scope !== 'All' ||
    search !== '';

  const scopeSummary =
    scope === 'All'
      ? allDates.length
        ? `${formatDate(allDates[0])} – ${formatDate(allDates[allDates.length - 1])}`
        : 'All journey dates'
      : scope === 'stay' && stayWindow
        ? `Stay (${formatDayMonth(stayWindow.start)} – ${formatDayMonth(stayWindow.end)})`
        : formatDate(scope);

  function resetFilters() {
    setSelectedDate('All');
    setSelectedArea('All');
    setSelectedType('All');
    setSelectedGender('All');
    setSelectedJourneyMode('All');
    setSelectedJourney('All');
    setSelectedStatus('All');
    setScope('All');
    setSearch('');
  }

  function toggleDate(date) {
    setSelectedDate((current) => (current === date ? 'All' : date));
  }

  function toggleArea(area) {
    setSelectedArea((current) => (current === area ? 'All' : area));
  }

  function toggleStatus(status) {
    setSelectedStatus((current) => (current === status ? 'All' : status));
  }

  function handleChartDate(entry) {
    const fullDate = entry?.fullDate ?? entry?.payload?.fullDate;
    if (fullDate) toggleDate(fullDate);
  }

  function exportCSV() {
    const headers = [
      'Journey Date',
      'Name',
      'Type',
      'Contact',
      'Area',
      'Journey type',
      'Journey pickup',
      'Fare Status',
      'Amount',
      'Payment Date',
      'Transaction ID',
    ];

    const data = filteredRows.map((row) => [
      journeyDateLabel(row),
      row.name,
      row.type,
      row.contact,
      row.area,
      `${row.journeyMode} (${row.journeyLabel})`,
      row.journey,
      row.status,
      row.amount,
      row.paymentDate || '—',
      row.transactionId || '—',
    ]);

    const csv = [headers, ...data]
      .map((line) => line.map((value) => `"${String(value).replace(/"/g, '""')}"`).join(','))
      .join('\n');

    const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${eventKey}-dashboard.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  if (loading && !passengers.length) {
    return (
      <article className="rounded-2xl border border-line bg-white px-5 py-16 text-center">
        <p className="text-sm font-semibold text-ink">Loading dashboard…</p>
        <p className="mt-1 text-xs text-muted">Fetching passenger and fare records.</p>
      </article>
    );
  }

  return (
    <div className="space-y-6">
      {error && (
        <div className="rounded-xl border border-red-200 bg-danger-soft px-4 py-3 text-xs font-semibold text-red-700" role="alert">
          {error}
        </div>
      )}

      {!passengers.length ? (
        <article className="rounded-2xl border border-line bg-white px-5 py-16 text-center">
          <p className="text-sm font-semibold text-ink">No registrations yet</p>
          <p className="mt-1 text-xs text-muted">
            Register a passenger with a journey date to see the dashboard fill up.
          </p>
        </article>
      ) : (
        <>
          {/* REPORTING PERIOD / ACTIONS */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-white p-4">
            <div className="flex items-center gap-2">
              <CalendarDays className="text-primary" size={20} />
              <div>
                <h3 className="text-sm font-semibold text-ink">{eventName} reporting period</h3>
                <p className="text-xs text-muted">{scopeSummary}</p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setScope('All');
                  setSelectedDate('All');
                }}
                className={`rounded-lg px-4 py-2 text-xs font-semibold transition ${
                  scope === 'All'
                    ? 'bg-primary text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                All dates
              </button>

              {stayWindow && (
                <button
                  type="button"
                  onClick={() => {
                    setScope('stay');
                    setSelectedDate('All');
                  }}
                  className={`rounded-lg px-4 py-2 text-xs font-semibold transition ${
                    scope === 'stay'
                      ? 'bg-violet-600 text-white'
                      : 'bg-violet-50 text-violet-700 hover:bg-violet-100'
                  }`}
                >
                  Stay ({formatDayMonth(stayWindow.start)} – {formatDayMonth(stayWindow.end)})
                </button>
              )}

              {allDates.map((date) => (
                <button
                  key={date}
                  type="button"
                  onClick={() => {
                    setScope(date);
                    setSelectedDate('All');
                  }}
                  className={`rounded-lg px-4 py-2 text-xs font-semibold transition ${
                    scope === date
                      ? 'bg-primary text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {formatChipDate(date)}
                </button>
              ))}

              <button
                type="button"
                onClick={() => setReloadKey((value) => value + 1)}
                disabled={loading}
                className="flex items-center gap-2 rounded-lg border border-line-strong bg-white px-4 py-2 text-xs font-semibold text-ink transition hover:border-primary hover:bg-primary-soft hover:text-primary disabled:opacity-60"
              >
                <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
                Refresh
              </button>
              <button
                type="button"
                onClick={exportCSV}
                className="flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-white transition hover:bg-primary-dark"
              >
                <Download size={15} />
                Export CSV
              </button>
            </div>
          </div>

          {/* KPI CARDS */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
            <MetricCard
              title="Passenger Journeys"
              value={totalRecords}
              subtitle="Journey-date records"
              icon={Users}
              color="text-blue-600"
              bg="bg-blue-50"
            />
            <MetricCard
              title="Unique Passengers"
              value={uniquePassengers}
              subtitle="Distinct passengers"
              icon={UserCheck}
              color="text-emerald-600"
              bg="bg-emerald-50"
            />
            <MetricCard
              title="Stay Journeys"
              value={stayJourneys}
              subtitle="Flat-fare stay passengers"
              icon={BedDouble}
              color="text-violet-600"
              bg="bg-violet-50"
            />
            <MetricCard
              title="Fare Amount"
              value={formatMoney(totalFare)}
              subtitle="Sum of displayed row amounts"
              icon={Wallet}
              color="text-violet-600"
              bg="bg-violet-50"
            />
            <MetricCard
              title="Pending Records"
              value={pendingCount}
              subtitle="Pending payment status"
              icon={AlertCircle}
              color="text-red-600"
              bg="bg-red-50"
            />
          </div>

          {/* JOURNEY TIMELINE */}
          <div className="rounded-2xl border border-line bg-white p-5">
            <SectionTitle
              title="Journey Timeline"
              subtitle="Click a date to explore passenger bookings"
              action={
                <button
                  type="button"
                  onClick={() => {
                    setSelectedDate('All');
                    setScope('All');
                  }}
                  className="text-xs font-semibold text-primary"
                >
                  View all dates
                </button>
              }
            />

            {dailyData.length ? (
              <div className="grid grid-cols-3 gap-3 sm:grid-cols-5 lg:grid-cols-9">
                {dailyData.map((day) => {
                  const total = day.Passengers || 0;
                  const share = (value) => (total ? `${(value / total) * 100}%` : '0%');
                  return (
                    <button
                      key={day.fullDate}
                      type="button"
                      onClick={() => toggleDate(day.fullDate)}
                      className={`rounded-xl border p-3 text-center transition-all hover:-translate-y-1 ${
                        selectedDate === day.fullDate
                          ? 'border-primary bg-primary-soft shadow-md'
                          : 'border-line hover:border-primary/40'
                      }`}
                    >
                      <p className="text-xs text-muted">{day.date}</p>
                      <p className="my-2 text-2xl font-bold text-ink">{day.Passengers}</p>
                      <div className="flex h-1.5 overflow-hidden rounded-full bg-slate-100">
                        <div className="bg-blue-500" style={{ width: share(day.Satsang) }} />
                        <div className="bg-emerald-500" style={{ width: share(day.Sewadal) }} />
                        <div className="bg-violet-500" style={{ width: share(day.Stay) }} />
                      </div>
                      <p className="mt-2 text-[10px] text-muted">
                        {scope === 'All'
                          ? `${day.Passengers} total${day.Stay > 0 ? ` · ${day.Stay} Stay` : ''}`
                          : day.Stay
                            ? `${day.Stay} Stay`
                            : 'Passengers'}
                      </p>
                    </button>
                  );
                })}
              </div>
            ) : (
              <p className="rounded-xl border border-dashed border-line px-4 py-8 text-center text-xs text-muted">
                No journey dates match these filters.
              </p>
            )}
          </div>

          {/* CHART ROW 1 */}
          <div className="grid grid-cols-1 gap-5 xl:grid-cols-4">
            <div className="rounded-2xl border border-line bg-white p-5 min-w-0 xl:col-span-2">
              <SectionTitle
                title="Daily Passenger Movement"
                subtitle="Satsang and Sewadal passenger distribution across journey dates"
                action={
                  <select
                    value={chartMode}
                    onChange={(event) => setChartMode(event.target.value)}
                    className="rounded-lg border border-line-strong p-2 text-xs"
                  >
                    <option value="bar">Stacked Bar</option>
                    <option value="line">Trend Line</option>
                    <option value="area">Area Chart</option>
                  </select>
                }
              />

              <ResponsiveContainer width="100%" height={300}>
                {chartMode === 'bar' ? (
                  <BarChart data={dailyData}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                    <YAxis allowDecimals={false} />
                    <Tooltip />
                    <Legend />
                    <Bar dataKey="Satsang" stackId="a" fill={COLORS.Satsang} cursor="pointer" onClick={handleChartDate} />
                    <Bar dataKey="Sewadal" stackId="a" fill={COLORS.Sewadal} radius={[5, 5, 0, 0]} cursor="pointer" onClick={handleChartDate} />
                  </BarChart>
                ) : chartMode === 'line' ? (
                  <LineChart data={dailyData}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                    <YAxis allowDecimals={false} />
                    <Tooltip />
                    <Legend />
                    <Line type="monotone" dataKey="Satsang" stroke={COLORS.Satsang} strokeWidth={3} />
                    <Line type="monotone" dataKey="Sewadal" stroke={COLORS.Sewadal} strokeWidth={3} />
                  </LineChart>
                ) : (
                  <AreaChart data={dailyData}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                    <YAxis allowDecimals={false} />
                    <Tooltip />
                    <Legend />
                    <Area type="monotone" dataKey="Satsang" stackId="1" stroke={COLORS.Satsang} fill={COLORS.Satsang} fillOpacity={0.3} />
                    <Area type="monotone" dataKey="Sewadal" stackId="1" stroke={COLORS.Sewadal} fill={COLORS.Sewadal} fillOpacity={0.3} />
                  </AreaChart>
                )}
              </ResponsiveContainer>

              <div className="mt-3 rounded-xl bg-blue-50 p-3 text-xs text-blue-800">
                <TrendingUp className="mr-2 inline" size={15} />
                {peak && chartVolume(peak) > 0
                  ? `Highest passenger volume: ${formatDate(peak.fullDate)} with ${chartVolume(peak)} journey records.`
                  : 'No passenger volume matches the current filters.'}
              </div>
            </div>

            <div className="rounded-2xl border border-line bg-white p-5 min-w-0">
              <SectionTitle title="Passenger Composition" subtitle="Satsang vs Sewadal" />

              <ResponsiveContainer width="100%" height={235}>
                <PieChart>
                  <Pie
                    data={typeData}
                    dataKey="value"
                    nameKey="name"
                    innerRadius={65}
                    outerRadius={95}
                    paddingAngle={4}
                    cursor="pointer"
                    onClick={(entry) => {
                      const name = entry?.name ?? entry?.payload?.name;
                      if (name) setSelectedType((current) => (current === name ? 'All' : name));
                    }}
                  >
                    {typeData.map((entry) => (
                      <Cell key={entry.name} fill={COLORS[entry.name]} />
                    ))}
                  </Pie>
                  <Tooltip />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>

              <div className="mt-3 grid grid-cols-2 gap-3">
                {typeData.map((item) => (
                  <button
                    key={item.name}
                    type="button"
                    onClick={() => setSelectedType((current) => (current === item.name ? 'All' : item.name))}
                    className="rounded-xl bg-slate-50 p-3 text-left transition hover:bg-slate-100"
                  >
                    <span className="mb-2 block h-2 w-2 rounded-full" style={{ background: COLORS[item.name] }} />
                    <p className="text-xs text-muted">{item.name}</p>
                    <p className="text-2xl font-bold text-ink">{item.value}</p>
                  </button>
                ))}
              </div>
            </div>

            <div className="rounded-2xl border border-line bg-white p-5 min-w-0">
              <SectionTitle title="Gender Distribution" subtitle="Male vs Female vs Other" />

              <ResponsiveContainer width="100%" height={235}>
                <PieChart>
                  <Pie
                    data={genderData}
                    dataKey="value"
                    nameKey="name"
                    innerRadius={65}
                    outerRadius={95}
                    paddingAngle={4}
                    cursor="pointer"
                    onClick={(entry) => {
                      const name = entry?.name ?? entry?.payload?.name;
                      if (name) setSelectedGender((current) => (current === name ? 'All' : name));
                    }}
                  >
                    {genderData.map((entry) => (
                      <Cell key={entry.name} fill={COLORS[entry.name]} />
                    ))}
                  </Pie>
                  <Tooltip />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>

              <div className="mt-3 grid grid-cols-3 gap-3">
                {genderData.map((item) => (
                  <button
                    key={item.name}
                    type="button"
                    onClick={() => setSelectedGender((current) => (current === item.name ? 'All' : item.name))}
                    className="rounded-xl bg-slate-50 p-3 text-left transition hover:bg-slate-100"
                  >
                    <span className="mb-2 block h-2 w-2 rounded-full" style={{ background: COLORS[item.name] }} />
                    <p className="text-xs text-muted">{item.name}</p>
                    <p className="text-2xl font-bold text-ink">{item.value}</p>
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* CHART ROW 2 */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            <div className="rounded-2xl border border-line bg-white p-5 min-w-0">
              <SectionTitle
                title="Area-wise Passenger Distribution"
                subtitle="Select an area to filter the passenger records"
              />

              <ResponsiveContainer width="100%" height={280}>
                <BarChart data={areaData} layout="vertical" margin={{ left: 15, right: 20 }}>
                  <CartesianGrid strokeDasharray="3 3" horizontal={false} />
                  <XAxis type="number" allowDecimals={false} />
                  <YAxis type="category" dataKey="area" width={140} tick={{ fontSize: 10 }} />
                  <Tooltip />
                  <Bar
                    dataKey="passengers"
                    name="Journey records"
                    fill="#4779EA"
                    radius={[0, 6, 6, 0]}
                    barSize={24}
                    cursor="pointer"
                    onClick={(entry) => {
                      const area = entry?.area ?? entry?.payload?.area;
                      if (area) toggleArea(area);
                    }}
                  >
                    {areaData.map((entry) => (
                      <Cell
                        key={entry.area}
                        fill={selectedArea === entry.area ? '#153F9E' : '#4779EA'}
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>

              <div className="mt-3 flex flex-wrap gap-2">
                {areaOptions.map((area) => (
                  <button
                    key={area}
                    type="button"
                    onClick={() => toggleArea(area)}
                    className={`rounded-lg px-3 py-2 text-xs ${
                      selectedArea === area
                        ? 'bg-primary text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {area}
                  </button>
                ))}
              </div>
            </div>

            <div className="rounded-2xl border border-line bg-white p-5 min-w-0">
              <SectionTitle
                title="Payment Status Analysis"
                subtitle="Click a payment type to filter bookings"
              />

              <div className="grid grid-cols-1 items-center gap-3 sm:grid-cols-2">
                <ResponsiveContainer width="100%" height={240}>
                  <PieChart>
                    <Pie
                      data={activePaymentData}
                      dataKey="value"
                      nameKey="name"
                      innerRadius={55}
                      outerRadius={90}
                      paddingAngle={4}
                      isAnimationActive={false}
                      cursor="pointer"
                      onClick={(entry) => {
                        const name = entry?.name ?? entry?.payload?.name;
                        if (name) toggleStatus(name);
                      }}
                    >
                      {activePaymentData.map((item) => (
                        <Cell key={item.name} fill={COLORS[item.name]} />
                      ))}
                    </Pie>
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>

                <div className="space-y-3">
                  {paymentData.map((item) => (
                    <button
                      key={item.name}
                      type="button"
                      onClick={() => toggleStatus(item.name)}
                      className="w-full text-left"
                    >
                      <div className="mb-1 flex justify-between text-xs">
                        <span className="flex items-center gap-2">
                          <span
                            className="h-2.5 w-2.5 rounded-full"
                            style={{ background: COLORS[item.name] }}
                          />
                          {item.name}
                        </span>
                        <strong>{item.value}</strong>
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                        <div
                          className="h-full rounded-full"
                          style={{
                            background: COLORS[item.name],
                            width: `${totalRecords ? (item.value / totalRecords) * 100 : 0}%`,
                          }}
                        />
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* CHART ROW 3 */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            <div className="rounded-2xl border border-line bg-white p-5 min-w-0">
              <SectionTitle
                title="Daily Fare Amount Trend"
                subtitle="Sum of displayed fare amounts by journey date"
              />

              <ResponsiveContainer width="100%" height={280}>
                <AreaChart data={dailyData}>
                  <defs>
                    <linearGradient id="fareGradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#10A579" stopOpacity={0.3} />
                      <stop offset="95%" stopColor="#10A579" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                  <YAxis tickFormatter={(value) => `₹${value}`} />
                  <Tooltip formatter={(value) => formatMoney(value)} />
                  <Area
                    type="monotone"
                    dataKey="Fare"
                    stroke="#10A579"
                    strokeWidth={3}
                    fill="url(#fareGradient)"
                    activeDot={{ r: 7 }}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>

            <div className="rounded-2xl border border-line bg-white p-5 min-w-0">
              <SectionTitle title="Booking Pattern" subtitle="Unique passengers by booking type" />

              <ResponsiveContainer width="100%" height={260}>
                <PieChart>
                  <Pie
                    data={bookingPattern}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    outerRadius={95}
                    innerRadius={55}
                    paddingAngle={5}
                  >
                    {bookingPattern.map((entry) => (
                      <Cell key={entry.name} fill={COLORS[entry.name]} />
                    ))}
                  </Pie>
                  <Tooltip />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>

              <p className="text-center text-xs text-muted">
                Single-date, multiple-date / range, and flat-fare Stay booking patterns.
              </p>
            </div>
          </div>

          {/* JOURNEY HEATMAP */}
          <div className="rounded-2xl border border-line bg-white p-5 min-w-0">
            <SectionTitle
              title="Journey Intensity Heatmap"
              subtitle="Visual comparison of passenger volume and pending payment records"
            />

            <div className="grid grid-cols-3 gap-3 sm:grid-cols-5 lg:grid-cols-9">
              {dailyData.map((day) => {
                const background =
                  day.Passengers >= 4
                    ? 'bg-blue-600 text-white'
                    : day.Passengers >= 2
                      ? 'bg-blue-200 text-blue-900'
                      : 'bg-blue-50 text-blue-900';
                return (
                  <button
                    key={day.fullDate}
                    type="button"
                    onClick={() => toggleDate(day.fullDate)}
                    className={`rounded-xl p-3 text-center transition hover:scale-105 ${background} ${
                      selectedDate === day.fullDate ? 'ring-4 ring-blue-300' : ''
                    }`}
                  >
                    <p className="text-xs opacity-80">{day.date}</p>
                    <p className="my-2 text-2xl font-bold">{day.Passengers}</p>
                    <p className="text-[10px]">{day.Pending} pending</p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* PASSENGER EXPLORER */}
          <div className="overflow-hidden rounded-2xl border border-line bg-white">
            <div className="border-b border-line p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="font-bold text-ink">Passenger Explorer</h3>
                  <p className="mt-1 text-xs text-muted">
                    Explore and inspect individual journey records
                  </p>
                </div>
                <span className="rounded-full bg-primary-soft px-3 py-1.5 text-xs font-bold text-primary">
                  {totalRecords} RECORDS
                </span>
              </div>

              <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6">
                <div className="relative">
                  <Search size={16} className="absolute left-3 top-3 text-muted" />
                  <input
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder="Search passenger..."
                    className="w-full rounded-lg border border-line-strong py-2.5 pl-9 pr-3 text-sm outline-none focus:border-primary"
                  />
                </div>

                <select
                  value={selectedType}
                  onChange={(event) => setSelectedType(event.target.value)}
                  className="rounded-lg border border-line-strong p-2.5 text-sm"
                >
                  <option value="All">All passenger types</option>
                  <option value="Satsang">Satsang</option>
                  <option value="Sewadal">Sewadal</option>
                </select>

                <select
                  value={selectedGender}
                  onChange={(event) => setSelectedGender(event.target.value)}
                  className="rounded-lg border border-line-strong p-2.5 text-sm"
                >
                  <option value="All">All genders</option>
                  {GENDERS.map((gender) => (
                    <option key={gender} value={gender}>{gender}</option>
                  ))}
                </select>

                <select
                  value={selectedJourneyMode}
                  onChange={(event) => setSelectedJourneyMode(event.target.value)}
                  className="rounded-lg border border-line-strong p-2.5 text-sm"
                >
                  <option value="All">All journey types</option>
                  {JOURNEY_MODES.map((mode) => (
                    <option key={mode} value={mode}>{mode}</option>
                  ))}
                </select>

                <select
                  value={selectedJourney}
                  onChange={(event) => setSelectedJourney(event.target.value)}
                  className="rounded-lg border border-line-strong p-2.5 text-sm"
                >
                  <option value="All">All journeys</option>
                  {JOURNEYS.map((journey) => (
                    <option key={journey} value={journey}>{journey}</option>
                  ))}
                </select>

                <select
                  value={selectedStatus}
                  onChange={(event) => setSelectedStatus(event.target.value)}
                  className="rounded-lg border border-line-strong p-2.5 text-sm"
                >
                  <option value="All">All payment statuses</option>
                  {FARE_STATUSES.map((status) => (
                    <option key={status} value={status}>{status}</option>
                  ))}
                </select>

                <select
                  value={selectedArea}
                  onChange={(event) => setSelectedArea(event.target.value)}
                  className="rounded-lg border border-line-strong p-2.5 text-sm"
                >
                  <option value="All">All areas</option>
                  {areaOptions.map((area) => (
                    <option key={area} value={area}>{area}</option>
                  ))}
                </select>
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-muted">
                  {activeFilters
                    ? 'Showing filtered passenger records'
                    : 'Showing all passenger records'}
                </p>
                <button
                  type="button"
                  onClick={resetFilters}
                  className="flex items-center gap-2 text-xs font-semibold text-primary hover:text-primary-dark"
                >
                  <RotateCcw size={14} />
                  Clear all filters
                </button>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="p-4">Journey Date</th>
                    <th className="p-4">Passenger</th>
                    <th className="p-4">Type</th>
                    <th className="p-4">Area</th>
                    <th className="p-4">Journey</th>
                    <th className="p-4">Payment</th>
                    <th className="p-4">Amount</th>
                    <th className="p-4">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredRows.map((row) => (
                    <tr key={row.key} className="transition hover:bg-blue-50/40">
                      <td className="whitespace-nowrap p-4 font-semibold text-slate-700">
                        {journeyDateLabel(row)}
                      </td>
                      <td className="p-4">
                        <p className="font-semibold text-ink">{row.name}</p>
                        <p className="text-xs text-muted">{row.contact}</p>
                      </td>
                      <td className="p-4 text-xs">{row.type}</td>
                      <td className="p-4 text-xs text-muted">{row.area}</td>
                      <td className="p-4 text-xs text-muted">
                        <span className="font-semibold text-ink">{row.journeyMode}</span>
                        <p className="mt-1 text-[10px]">{row.journeyLabel}</p>
                        <p className="mt-1 text-[10px] font-semibold text-primary">{row.journey}</p>
                      </td>
                      <td className="p-4">
                        <PaymentBadge status={row.status} />
                      </td>
                      <td className="whitespace-nowrap p-4 font-semibold">
                        {row.amount ? formatMoney(row.amount) : '—'}
                      </td>
                      <td className="p-4">
                        <button
                          type="button"
                          onClick={() => setSelectedRow(row)}
                          className="flex items-center gap-1 text-xs font-semibold text-primary hover:text-primary-dark"
                        >
                          <Eye size={15} />
                          View
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              {!filteredRows.length && (
                <div className="py-12 text-center text-muted">
                  <Search className="mx-auto mb-3" size={30} />
                  No passenger records found.
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="mx-auto mt-3 block text-sm font-semibold text-primary"
                  >
                    Clear filters
                  </button>
                </div>
              )}
            </div>

            <div className="border-t border-line bg-slate-50 p-4 text-xs text-slate-500">
              Displaying {filteredRows.length} of {rows.length} journey records
            </div>
          </div>
        </>
      )}

      {/* PASSENGER DETAIL MODAL */}
      {selectedRow && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
          onClick={() => setSelectedRow(null)}
          role="presentation"
        >
          <div
            className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl"
            onClick={(event) => event.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-label="Passenger details"
          >
            <div className="mb-6 flex items-start justify-between">
              <div>
                <h2 className="text-xl font-bold text-ink">Passenger Details</h2>
                <p className="mt-1 text-xs text-muted">Journey record</p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedRow(null)}
                className="rounded-lg p-2 hover:bg-slate-100"
                aria-label="Close details"
              >
                <X size={20} />
              </button>
            </div>

            <div className="mb-5 rounded-xl bg-primary-soft p-4">
              <h3 className="text-lg font-bold text-primary-dark">{selectedRow.name}</h3>
              <p className="mt-1 text-xs text-primary">
                {selectedRow.type} · {selectedRow.area}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-4">
              {[
                ['Contact', selectedRow.contact],
                ['Journey Date', journeyDateLabel(selectedRow)],
                ['Journey Type', selectedRow.journeyMode],
                ['Full Journey', selectedRow.journeyLabel],
                ['Journey', selectedRow.journey],
                ['Payment Status', selectedRow.status],
                ['Amount', selectedRow.amount ? formatMoney(selectedRow.amount) : '—'],
                ['Payment Date', selectedRow.paymentDate ? formatDate(selectedRow.paymentDate) : '—'],
                ['Transaction ID', selectedRow.transactionId || '—'],
              ].map(([label, value]) => (
                <div key={label} className="rounded-xl bg-slate-50 p-3">
                  <p className="mb-2 text-xs text-muted">{label}</p>
                  <p className="break-words text-sm font-semibold text-ink">{value}</p>
                </div>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setSelectedRow(null)}
              className="mt-6 w-full rounded-xl bg-primary py-3 text-sm font-semibold text-white transition hover:bg-primary-dark"
            >
              Close Details
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
