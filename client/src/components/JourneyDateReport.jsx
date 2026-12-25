import { useEffect, useMemo, useRef, useState } from 'react';
import { api } from '../api.js';
import CalendarPicker from './CalendarPicker.jsx';
import ConfirmDialog from './ConfirmDialog.jsx';
import Field from './Field.jsx';
import PassengerForm from './PassengerForm.jsx';
import {
  applyPassengerPatch,
  describeJourney,
  FARE_STATUSES,
  formatDate,
  fromRecord,
  GENDERS,
  isValidDate,
  JOURNEYS,
  JOURNEY_MODES,
  PASSENGER_TYPES,
  toPayload,
  validatePassenger,
} from '../utils/passenger.js';
const FILTER_MODES = ['Single', 'Range', 'All', 'Stay'];
const MODE_LABELS = {
  Single: 'Single date',
  Range: 'Date range',
  All: 'All dates',
  Stay: 'Stay',
};
const EMPTY_FILTERS = {
  name: '',
  passengerType: '',
  gender: '',
  journeyType: '',
  journey: '',
  area: '',
  fareStatus: '',
  paymentDate: '',
  transactionId: '',
};
const money = (value) =>
  value === null || value === undefined || value === '' ? '—' : `₹${Number(value).toFixed(2)}`;

const formatDayMonth = (value) => {
  if (!isValidDate(value)) return '—';
  const [year, month, day] = value.split('-').map(Number);
  return new Date(year, month - 1, day).toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
  });
};

// Stay spans several dates, so show the stay span as a single Journey Date
// entry instead of repeating one row per stay date.
function journeyDateLabel(row) {
  if (row.journeyMode !== 'Stay') return formatDate(row.date);
  const dates = Array.isArray(row.journeyDates) ? row.journeyDates : [];
  if (dates.length <= 1) return formatDate(row.date);
  return `${formatDayMonth(dates[0])} → ${formatDayMonth(dates[dates.length - 1])}`;
}

function fareForDate(passenger, date) {
  const fare = (Array.isArray(passenger.dateFares) ? passenger.dateFares : []).find(
    (item) => item.date === date
  );
  return (
    fare || {
      fareStatus: passenger.fareStatus,
      fareAmount: passenger.fareAmount,
      paymentDate: passenger.paymentDate,
      transactionId: passenger.transactionId,
    }
  );
}

export default function JourneyDateReport({
  areas = [],
  canEdit = false,
  eventKey = 'advance-sewa',
  eventName = 'Advance Sewa',
  farePerDay = 190,
  stayFare = 180,
  onPassengerUpdated,
  onPassengerDeleted,
}) {
  const [filterMode, setFilterMode] = useState('Range');
  const [includeStay, setIncludeStay] = useState(false);
  const [dates, setDates] = useState([]);
  const [rows, setRows] = useState([]);
  const [range, setRange] = useState(null);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);
  const [error, setError] = useState('');
  const [downloading, setDownloading] = useState(false);
  const [downloaded, setDownloaded] = useState('');
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [editing, setEditing] = useState(null);
  const [editError, setEditError] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);
  const [deletingId, setDeletingId] = useState('');
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [actionNotice, setActionNotice] = useState('');
  const [reportTab, setReportTab] = useState('report');
  const [remarks, setRemarks] = useState('');
  const [remarkDrafts, setRemarkDrafts] = useState({});
  const [savingRemarkId, setSavingRemarkId] = useState('');
  const editNameRef = useRef(null);
  const isEditing = Boolean(editing);

  const remarksStorageKey = `bus-booking:report-remarks:${eventKey}`;

  useEffect(() => {
    try {
      setRemarks(window.localStorage.getItem(remarksStorageKey) || '');
    } catch {
      setRemarks('');
    }
  }, [remarksStorageKey]);

  function handleRemarksChange(event) {
    const value = event.target.value;
    setRemarks(value);
    try {
      window.localStorage.setItem(remarksStorageKey, value);
    } catch {
      // Ignore storage failures.
    }
  }

  useEffect(() => {
    if (!isEditing) return undefined;

    function handleKeyDown(event) {
      if (event.key === 'Escape' && !savingEdit) {
        setEditing(null);
        setEditError('');
      }
    }

    document.addEventListener('keydown', handleKeyDown);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [isEditing, savingEdit]);

  useEffect(() => {
    if (isEditing) editNameRef.current?.focus();
  }, [isEditing]);

  function updateFilter(field) {
    return (event) => {
      const value = event.target.value;
      setFilters((current) => ({ ...current, [field]: value }));
      setDownloaded('');
    };
  }

  function updateNumericFilter(field, maxLength = 100) {
    return (event) => {
      const value = event.target.value.replace(/\D/g, '').slice(0, maxLength);
      setFilters((current) => ({ ...current, [field]: value }));
      setDownloaded('');
    };
  }

  function handleClearFilters() {
    setFilters({ ...EMPTY_FILTERS });
    setDownloaded('');
    setActionNotice('');
  }

  function handleModeChange(nextMode) {
    setFilterMode(nextMode);
    setDates([]);
    setRows([]);
    setRange(null);
    setSearched(false);
    setError('');
    setDownloaded('');
    setActionNotice('');
    setFilters({ ...EMPTY_FILTERS });
  }

  function handleClear() {
    setDates([]);
    setRows([]);
    setRange(null);
    setSearched(false);
    setError('');
    setDownloaded('');
    setActionNotice('');
    setIncludeStay(false);
    setFilters({ ...EMPTY_FILTERS });
  }

  function handleIncludeStayChange(event) {
    setIncludeStay(event.target.checked);
    setDownloaded('');
    setActionNotice('');
  }

  async function handleSearch() {
    const isStayFilter = filterMode === 'Stay';
    const showAll = filterMode === 'All' || isStayFilter;

    if (!showAll && !dates.length) {
      setError('Select at least one journey date.');
      return;
    }

    const from = dates[0];
    const to = filterMode === 'Single' ? from : dates[dates.length - 1];
    setLoading(true);
    setError('');
    setDownloaded('');
    setActionNotice('');
    try {
      const data = showAll
        ? await api.listAllPassengers(eventKey)
        : await api.listPassengersByDate(from, to, eventKey);
      const passengers = data.passengers || [];
      setRows(isStayFilter ? passengers.filter((item) => item.journeyMode === 'Stay') : passengers);
      setRange(showAll ? null : { from: data.from, to: data.to });
      setSearched(true);
    } catch (err) {
      setError(err.message || 'Unable to load the report.');
      setRows([]);
      setSearched(false);
    } finally {
      setLoading(false);
    }
  }

  function openEditDialog(row) {
    setEditing({
      id: row.id,
      draft: fromRecord(row),
      errors: {},
    });
    setEditError('');
    setActionNotice('');
  }

  function closeEditDialog() {
    if (savingEdit) return;
    setEditing(null);
    setEditError('');
  }

  function updateEditDraft(patch) {
    setEditing((previous) => {
      if (!previous) return previous;
      return {
        ...previous,
        draft: applyPassengerPatch(previous.draft, patch),
        errors: {},
      };
    });
    setEditError('');
  }

  async function handleEditSubmit(event) {
    event.preventDefault();
    if (!editing || savingEdit) return;

    const found = validatePassenger(editing.draft);
    if (Object.keys(found).length) {
      setEditing((previous) => (previous ? { ...previous, errors: found } : previous));
      setEditError('Fix the highlighted fields before saving.');
      return;
    }

    setSavingEdit(true);
    setEditError('');
    setActionNotice('');
    try {
      const { passenger } = await api.updatePassenger(
        editing.id,
        toPayload(editing.draft, eventKey)
      );
      const stillMatches = filterMode !== 'Stay' || passenger.journeyMode === 'Stay';
      const matchingDates = !stillMatches
        ? []
        : filterMode === 'All' || filterMode === 'Stay'
          ? passenger.journeyDates || []
          : range
            ? (passenger.journeyDates || []).filter((date) => date >= range.from && date <= range.to)
            : [];

      setRows((previous) => {
        const next = previous.filter((item) => item.id !== passenger.id);
        if (matchingDates.length) next.push({ ...passenger, matchingDates });
        return next.sort((a, b) => {
          const aDate = a.matchingDates?.[0] || '';
          const bDate = b.matchingDates?.[0] || '';
          return aDate.localeCompare(bDate) || a.name.localeCompare(b.name);
        });
      });
      onPassengerUpdated?.(passenger);
      setActionNotice(`${passenger.name} updated successfully.`);
      setEditing(null);
    } catch (err) {
      if (err.details && Object.keys(err.details).length) {
        setEditing((previous) => (previous ? { ...previous, errors: err.details } : previous));
      }
      setEditError(err.message || 'Unable to update passenger.');
    } finally {
      setSavingEdit(false);
    }
  }

  function requestDeleteRow(row) {
    if (deletingId) return;
    setDeleteTarget({
      id: row.id,
      name: row.name,
      title: 'Delete passenger?',
      message: `Delete "${row.name}" from ${eventName}?`,
      details: 'This also removes all journey dates and fare details for this passenger.',
      confirmLabel: 'Delete passenger',
    });
  }

  async function handleConfirmDeleteRow() {
    if (!deleteTarget || deletingId) return;
    const target = deleteTarget;
    setDeletingId(target.id);
    setError('');
    setActionNotice('');
    try {
      await api.deletePassenger(target.id);
      setRows((previous) => previous.filter((item) => item.id !== target.id));
      onPassengerDeleted?.(target.id);
      setActionNotice(`${target.name} deleted successfully.`);
      setDeleteTarget(null);
    } catch (err) {
      setError(err.message || 'Unable to delete passenger.');
    } finally {
      setDeletingId('');
    }
  }

  function remarkValue(row) {
    return Object.prototype.hasOwnProperty.call(remarkDrafts, row.id) ? remarkDrafts[row.id] : (row.remarks || '');
  }

  async function saveRemark(row) {
    const value = remarkValue(row).trim().slice(0, 500);
    const current = String(row.remarks || '').trim();
    if (value === current) {
      setRemarkDrafts((prev) => {
        if (!Object.prototype.hasOwnProperty.call(prev, row.id)) return prev;
        const next = { ...prev };
        delete next[row.id];
        return next;
      });
      return;
    }

    setSavingRemarkId(row.id);
    setError('');
    setActionNotice('');
    try {
      const payload = toPayload(fromRecord({ ...row, remarks: value }), eventKey);
      const { passenger } = await api.updatePassenger(row.id, payload);
      setRows((prev) =>
        prev.map((item) =>
          item.id === passenger.id ? { ...item, ...passenger, matchingDates: item.matchingDates } : item
        )
      );
      setRemarkDrafts((prev) => {
        const next = { ...prev };
        delete next[row.id];
        return next;
      });
      onPassengerUpdated?.(passenger);
      setActionNotice(`Remarks saved for ${passenger.name}.`);
    } catch (err) {
      setError(err.message || 'Unable to save remarks.');
    } finally {
      setSavingRemarkId('');
    }
  }

  async function handleDownload() {
    if (!searched || !visibleRows.length) return;

    setDownloading(true);
    setError('');
    try {
      const { default: writeExcelFile } = await import('write-excel-file/browser');
      const header = [
        'Journey Date', 'Name', 'Type', 'Gender', 'Contact', 'Area',
        'Journey Type', 'Journey', 'Full Journey', 'Fare Status', 'Fare Amount',
        'Payment Date', 'Transaction ID', 'Remarks',
      ].map((value) => ({
        value,
        fontWeight: 'bold',
        backgroundColor: '#2563EB',
        textColor: '#FFFFFF',
        align: 'center',
      }));

      const data = visibleRows.map((row) => [
        journeyDateLabel(row),
        row.name,
        row.passengerType || '',
        row.gender,
        row.contact,
        row.area,
        row.journeyMode,
        row.fare.journey || row.journey || '',
        describeJourney(row.journeyMode, row.journeyDates),
        row.fare.fareStatus,
        row.fare.fareAmount === null || row.fare.fareAmount === undefined
          ? null
          : { value: Number(row.fare.fareAmount), type: Number, format: '#,##0.00' },
        row.fare.paymentDate || '',
        row.fare.transactionId || '',
        row.remarks || '',
      ]);

      const suffix = !range
        ? filterMode === 'Stay'
          ? 'stay'
          : 'all-dates'
        : range.from === range.to ? range.from : `${range.from}_to_${range.to}`;
      const fileName = `${eventKey}_journey-report_${suffix}${hasFilters ? '_filtered' : ''}.xlsx`;

      await writeExcelFile([header, ...data], {
        sheet: eventName.slice(0, 31),
        columns: [
          { width: 20 }, { width: 22 }, { width: 12 }, { width: 10 }, { width: 14 },
          { width: 22 }, { width: 12 }, { width: 14 }, { width: 44 }, { width: 14 },
          { width: 14 }, { width: 14 }, { width: 22 }, { width: 30 },
        ],
      }).toFile(fileName);

      setDownloaded(`Downloaded ${fileName}`);
    } catch (err) {
      setError(err.message || 'Unable to create the Excel file.');
    } finally {
      setDownloading(false);
    }
  }

  const reportRows = useMemo(() => {
    // Stay bookings are opt-in for the date-based filters. The Stay filter
    // always shows them, while Single/Range/All only add them when the
    // "Include Stay passengers" checkbox is ticked.
    const showStay = filterMode === 'Stay' || includeStay;

    return rows.flatMap((passenger) => {
      const matchingDates = passenger.matchingDates || [];

      if (passenger.journeyMode === 'Stay' && !showStay) return [];

      // A stay pays one flat fare for the whole stay, so show a single entry
      // for the passenger instead of one row per stay date.
      if (passenger.journeyMode === 'Stay') {
        const date = matchingDates[0];
        if (!date) return [];
        return [
          {
            ...passenger,
            date,
            fare: {
              fareStatus: passenger.fareStatus || '',
              fareAmount: passenger.fareAmount,
              paymentDate: passenger.paymentDate || '',
              transactionId: passenger.transactionId || '',
            },
          },
        ];
      }

      // A range is continuous; show only the start and end date entries (not
      // every middle date) so the report lists the two boundary travel dates.
      if (passenger.journeyMode === 'Range') {
        const journeyDates = Array.isArray(passenger.journeyDates) ? passenger.journeyDates : [];
        const start = journeyDates[0];
        const end = journeyDates[journeyDates.length - 1];
        const boundaryDates = [...new Set([start, end].filter(Boolean))];
        return boundaryDates
          .filter((date) => matchingDates.includes(date))
          .map((date) => ({
            ...passenger,
            date,
            fare: fareForDate(passenger, date),
          }));
      }

      return matchingDates.map((date) => ({
        ...passenger,
        date,
        fare: fareForDate(passenger, date),
      }));
    });
  }, [rows, filterMode, includeStay]);
  const hiddenStayCount =
    filterMode !== 'Stay' && !includeStay
      ? rows.filter((passenger) => passenger.journeyMode === 'Stay').length
      : 0;
  const hasFilters = Object.values(filters).some((value) => String(value).trim() !== '');
  const visibleRows = useMemo(() => {
    const name = filters.name.trim().toLowerCase();
    const transactionId = filters.transactionId.trim().toLowerCase();
    return reportRows.filter(
      (row) =>
        (!name || row.name.toLowerCase().includes(name)) &&
        (!filters.passengerType || row.passengerType === filters.passengerType) &&
        (!filters.gender || row.gender === filters.gender) &&
        (!filters.journeyType || row.journeyMode === filters.journeyType) &&
        (!filters.journey || (row.fare.journey || row.journey) === filters.journey) &&
        (!filters.area || row.area === filters.area) &&
        (!filters.fareStatus || row.fare.fareStatus === filters.fareStatus) &&
        (!filters.paymentDate || row.fare.paymentDate === filters.paymentDate) &&
        (!transactionId || (row.fare.transactionId || '').toLowerCase().includes(transactionId))
    );
  }, [reportRows, filters]);
  const areaOptions = [
    ...new Set([
      ...areas.map((area) => area.name),
      ...reportRows.map((row) => row.area),
      filters.area,
    ].filter(Boolean)),
  ].sort((a, b) => a.localeCompare(b));
  const pending = visibleRows.filter((row) => row.fare.fareStatus === 'Pending').length;
  const collected = visibleRows.reduce(
    (total, row) =>
      row.fare.fareStatus === 'Pending' ? total : total + (Number(row.fare.fareAmount) || 0),
    0
  );
  const rangeLabel = range
    ? range.from === range.to
      ? formatDate(range.from)
      : `${formatDate(range.from)} → ${formatDate(range.to)}`
    : filterMode === 'Stay'
      ? 'all Stay passengers'
      : 'all journey dates';

  return (
    <section className="card report-card">
      <div className="card-header">
        <div>
          <h2>{eventName} journey report</h2>
          <p>Pick a date, a range, or All dates, and tick Include Stay passengers to add Stay bookings. Choose Stay to list only Stay passengers.</p>
        </div>
        <span className="badge badge-muted">Report</span>
      </div>

      <div className="report-subtabs" role="tablist" aria-label="Report section">
        <button
          type="button"
          role="tab"
          aria-selected={reportTab === 'report'}
          className={`report-subtab${reportTab === 'report' ? ' active' : ''}`}
          onClick={() => setReportTab('report')}
        >
          Report
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={reportTab === 'remarks'}
          className={`report-subtab${reportTab === 'remarks' ? ' active' : ''}`}
          onClick={() => setReportTab('remarks')}
        >
          Remarks
        </button>
      </div>

      {reportTab === 'remarks' ? (
        <div className="report-remarks">
          <Field label="Remarks / notes" htmlFor="report-remarks">
            <textarea
              id="report-remarks"
              className="report-remarks-input"
              rows={10}
              placeholder="Write notes for this report..."
              value={remarks}
              onChange={handleRemarksChange}
            />
          </Field>
          <p className="field-hint">Notes are saved on this device for {eventName}.</p>
        </div>
      ) : (
      <>
      <div className="report-toolbar">
        <div className="field">
          <span className="field-label">Filter type</span>
          <div className="segmented" role="group" aria-label="Filter type">
            {FILTER_MODES.map((mode) => (
              <button
                key={mode}
                type="button"
                className={filterMode === mode ? 'active' : ''}
                aria-pressed={filterMode === mode}
                onClick={() => handleModeChange(mode)}
              >
                {MODE_LABELS[mode] || mode}
              </button>
            ))}
          </div>
          <label
            className={`stay-toggle${filterMode === 'Stay' ? ' is-disabled' : ''}`}
            title={
              filterMode === 'Stay'
                ? 'The Stay filter already shows every Stay passenger.'
                : undefined
            }
          >
            <input
              type="checkbox"
              checked={filterMode === 'Stay' || includeStay}
              onChange={handleIncludeStayChange}
              disabled={filterMode === 'Stay'}
            />
            <span>Include Stay passengers</span>
          </label>
        </div>

        {filterMode === 'All' || filterMode === 'Stay' ? (
          <Field label="Journey dates">
            <div className="flex min-h-10 items-center rounded-lg border border-dashed border-line bg-canvas px-3 text-xs text-muted">
              {filterMode === 'Stay'
                ? `All Stay passengers for ${eventName} are included — no date selection needed.`
                : `All journey dates for ${eventName} are included — no date selection needed.`}
            </div>
          </Field>
        ) : (
          <Field label={filterMode === 'Single' ? 'Journey date' : 'Journey dates'} htmlFor="report-calendar">
            <CalendarPicker
              key={filterMode}
              id="report-calendar"
              mode={filterMode}
              dates={dates}
              onChange={setDates}
            />
          </Field>
        )}

        <div className="report-actions">
          <button type="button" className="btn btn-primary" onClick={handleSearch} disabled={loading}>
            {loading ? 'Loading…' : 'Show List'}
          </button>
          <button type="button" className="btn btn-secondary" onClick={handleClear} disabled={loading}>
            Clear
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => window.print()}
            disabled={!searched || loading}
          >
            Print
          </button>
          <button
            type="button"
            className="btn btn-excel"
            onClick={handleDownload}
            disabled={!searched || !visibleRows.length || loading || downloading}
          >
            {downloading ? 'Preparing…' : 'Download Excel'}
          </button>
        </div>
      </div>

      <div className="report-filters">
        <div className="report-filters-head">
          <div>
            <strong>Search filters</strong>
            <span>
              {searched && hasFilters
                ? `${visibleRows.length} of ${reportRows.length} rows match your filters.`
                : hasFilters
                  ? 'Select journey dates and click Show List to apply these filters.'
                  : 'Filter by passenger, journey, area, fare or payment details.'}
            </span>
          </div>
          {hasFilters && (
            <button type="button" className="btn-small btn-secondary" onClick={handleClearFilters}>
              Reset filters
            </button>
          )}
        </div>

        <div className="report-filter-grid">
          <Field label="Name" htmlFor="report-filter-name">
            <input
              id="report-filter-name"
              type="search"
              placeholder="Search name"
              value={filters.name}
              onChange={updateFilter('name')}
            />
          </Field>

          <Field label="Type" htmlFor="report-filter-type">
            <select
              id="report-filter-type"
              value={filters.passengerType}
              onChange={updateFilter('passengerType')}
            >
              <option value="">All types</option>
              {PASSENGER_TYPES.map((type) => (
                <option key={type} value={type}>{type}</option>
              ))}
            </select>
          </Field>

          <Field label="Gender" htmlFor="report-filter-gender">
            <select
              id="report-filter-gender"
              value={filters.gender}
              onChange={updateFilter('gender')}
            >
              <option value="">All genders</option>
              {GENDERS.map((gender) => (
                <option key={gender} value={gender}>{gender}</option>
              ))}
            </select>
          </Field>

          <Field label="Journey type" htmlFor="report-filter-journey-type">
            <select
              id="report-filter-journey-type"
              value={filters.journeyType}
              onChange={updateFilter('journeyType')}
            >
              <option value="">All journey types</option>
              {JOURNEY_MODES.map((mode) => (
                <option key={mode} value={mode}>{mode}</option>
              ))}
            </select>
          </Field>

          <Field label="Journey" htmlFor="report-filter-journey">
            <select
              id="report-filter-journey"
              value={filters.journey}
              onChange={updateFilter('journey')}
            >
              <option value="">All journeys</option>
              {JOURNEYS.map((journey) => (
                <option key={journey} value={journey}>{journey}</option>
              ))}
            </select>
          </Field>

          <Field label="Area" htmlFor="report-filter-area">
            <select id="report-filter-area" value={filters.area} onChange={updateFilter('area')}>
              <option value="">All areas</option>
              {areaOptions.map((area) => (
                <option key={area} value={area}>{area}</option>
              ))}
            </select>
          </Field>

          <Field label="Fare status" htmlFor="report-filter-status">
            <select
              id="report-filter-status"
              value={filters.fareStatus}
              onChange={updateFilter('fareStatus')}
            >
              <option value="">All statuses</option>
              {FARE_STATUSES.map((status) => (
                <option key={status} value={status}>{status}</option>
              ))}
            </select>
          </Field>

          <Field label="Payment date" htmlFor="report-filter-payment-date">
            <input
              id="report-filter-payment-date"
              type="date"
              value={filters.paymentDate}
              onChange={updateFilter('paymentDate')}
            />
          </Field>

          <Field label="Transaction ID" htmlFor="report-filter-transaction">
            <input
              id="report-filter-transaction"
              type="search"
              inputMode="numeric"
              maxLength={100}
              placeholder="Search transaction ID"
              value={filters.transactionId}
              onChange={updateNumericFilter('transactionId')}
            />
          </Field>
        </div>
      </div>

      {error && <div className="banner banner-error">{error}</div>}
      {actionNotice && <div className="download-note">✓ {actionNotice}</div>}
      {downloaded && <div className="download-note">✓ {downloaded}</div>}

      {searched && (
        <>
          <div className="report-period">
            Showing <strong>{eventName}</strong> passenger fares for <strong>{rangeLabel}</strong>
            {filterMode !== 'Stay' && includeStay ? ' (including Stay passengers)' : ''}
          </div>

          <div className="report-stats">
            <div className="stat">
              <span>{filterMode === 'Stay' ? 'Stay passengers' : 'Matching journey dates'}</span>
              <strong>{visibleRows.length}</strong>
            </div>
            <div className="stat">
              <span>Pending fares</span>
              <strong>{pending}</strong>
            </div>
            <div className="stat">
              <span>Fare total</span>
              <strong>₹{collected.toFixed(2)}</strong>
            </div>
          </div>

          {reportRows.length === 0 ? (
            <p className="empty-state">
              {filterMode === 'Stay'
                ? 'No Stay passengers found for this event.'
                : hiddenStayCount > 0
                  ? 'Stay passengers are hidden. Tick "Include Stay passengers" to include them.'
                  : 'No passengers travelling on these dates.'}
            </p>
          ) : visibleRows.length === 0 ? (
            <p className="empty-state">No report rows match the selected filters.</p>
          ) : (
            <div className="table-wrap responsive-table-wrap">
              <table className="data-table compact responsive-table report-table">
                <thead>
                  <tr>
                    <th>Journey Date</th>
                    <th>Name</th>
                    <th>Type</th>
                    <th>Contact</th>
                    <th>Area</th>
                    <th>Full Journey</th>
                    <th>Journey</th>
                    <th>Fare Status</th>
                    <th>Amount</th>
                    <th>Payment Date</th>
                    <th>Transaction ID</th>
                    <th>Remarks</th>
                    {canEdit && <th>Actions</th>}
                  </tr>
                </thead>
                <tbody>
                  {visibleRows.map((row) => (
                    <tr key={`${row.id}-${row.date}`}>
                      <td data-label="Journey Date"><strong>{journeyDateLabel(row)}</strong></td>
                      <td data-label="Name">{row.name}</td>
                      <td data-label="Type">{row.passengerType || '—'}</td>
                      <td data-label="Contact">{row.contact}</td>
                      <td data-label="Area">{row.area}</td>
                      <td data-label="Full Journey">
                        <span className="muted">{row.journeyMode}</span>
                        <div className="journey-summary">
                          {describeJourney(row.journeyMode, row.journeyDates)}
                        </div>
                      </td>
                      <td data-label="Journey">{row.fare.journey || row.journey || '-'}</td>
                      <td data-label="Fare Status">
                        <span className={`status status-${row.fare.fareStatus?.toLowerCase() || 'none'}`}>
                          {row.fare.fareStatus}
                        </span>
                      </td>
                      <td data-label="Amount">{money(row.fare.fareAmount)}</td>
                      <td data-label="Payment Date">{row.fare.paymentDate || '—'}</td>
                      <td data-label="Transaction ID">{row.fare.transactionId || '-'}</td>
                      <td data-label="Remarks">
                        {canEdit ? (
                          <div className="report-remark-cell">
                            <input
                              type="text"
                              className="report-remark-input"
                              value={remarkValue(row)}
                              maxLength={500}
                              placeholder="Add remark"
                              onChange={(event) =>
                                setRemarkDrafts((prev) => ({ ...prev, [row.id]: event.target.value }))
                              }
                              onBlur={() => saveRemark(row)}
                              onKeyDown={(event) => {
                                if (event.key === 'Enter') {
                                  event.preventDefault();
                                  event.currentTarget.blur();
                                }
                              }}
                              aria-label={`Remarks for ${row.name}`}
                            />
                            {savingRemarkId === row.id && <span className="report-remark-saving">Saving...</span>}
                          </div>
                        ) : (
                          <span className="muted">{row.remarks || '-'}</span>
                        )}
                      </td>
                      {canEdit && (
                        <td className="actions-cell" data-label="Actions">
                          <button
                            type="button"
                            className="btn-small"
                            onClick={() => openEditDialog(row)}
                            disabled={savingEdit || deletingId === row.id}
                            aria-label={`Edit ${row.name}`}
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            className="btn-small btn-danger"
                            onClick={() => requestDeleteRow(row)}
                            disabled={savingEdit || Boolean(deletingId)}
                            aria-label={`Delete ${row.name}`}
                          >
                            {deletingId === row.id ? 'Deleting…' : 'Delete'}
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
      </>
      )}

      {editing && (
        <div
          className="modal-backdrop"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeEditDialog();
          }}
        >
          <div
            className="modal-card"
            role="dialog"
            aria-modal="true"
            aria-labelledby="report-edit-title"
          >
            <div className="modal-head">
              <div>
                <h2 id="report-edit-title">Edit passenger</h2>
                <p>Update passenger details, journey dates and fare information.</p>
              </div>
              <button
                type="button"
                className="modal-close"
                onClick={closeEditDialog}
                disabled={savingEdit}
                aria-label="Close edit dialog"
              >
                ×
              </button>
            </div>

            <form onSubmit={handleEditSubmit}>
              <div className="modal-body">
                {editError && <div className="banner banner-error">{editError}</div>}
                <PassengerForm
                  passenger={editing.draft}
                  errors={editing.errors}
                  onChange={(field, value) => updateEditDraft({ [field]: value })}
                  onPatch={updateEditDraft}
                  idPrefix="report-edit"
                  areas={areas}
                  farePerDay={farePerDay}
                  stayFare={stayFare}
                  eventKey={eventKey}
                  nameInputRef={editNameRef}
                />
              </div>

              <div className="modal-actions">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={closeEditDialog}
                  disabled={savingEdit}
                >
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={savingEdit}>
                  {savingEdit ? 'Saving…' : 'Save changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={deleteTarget?.title}
        message={deleteTarget?.message}
        details={deleteTarget?.details}
        confirmLabel={deleteTarget?.confirmLabel}
        busy={Boolean(deletingId)}
        onConfirm={handleConfirmDeleteRow}
        onCancel={() => setDeleteTarget(null)}
      />
    </section>
  );
}
