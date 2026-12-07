import { useEffect, useRef, useState } from 'react';
import { expandRange, formatDate, todayISO, toISODate } from '../utils/passenger.js';

const WEEKDAYS = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];

function Glyph({ path, size = 16 }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {path}
    </svg>
  );
}

const CALENDAR_ICON = (
  <>
    <rect x="3" y="5" width="18" height="16" rx="2" />
    <path d="M8 3v4M16 3v4M3 10h18" />
  </>
);
const CHEVRON_LEFT = <path d="M15 18l-6-6 6-6" />;
const CHEVRON_RIGHT = <path d="M9 18l6-6-6-6" />;

function firstOfMonth(iso) {
  const [year, month] = iso.split('-').map(Number);
  return new Date(year, month - 1, 1);
}

function labelFor(mode, dates) {
  const kind = String(mode).toLowerCase();
  if (kind === 'single') return dates[0] ? formatDate(dates[0]) : 'Select date';
  if (kind === 'range' || kind === 'stay') {
    if (dates.length > 1) return `${formatDate(dates[0])} → ${formatDate(dates[dates.length - 1])}`;
    if (dates.length === 1) return `${formatDate(dates[0])} → select end`;
    return kind === 'stay' ? 'Select stay dates' : 'Select date range';
  }
  if (dates.length) return `${dates.length} date${dates.length === 1 ? '' : 's'} selected`;
  return 'Select dates';
}

export default function CalendarPicker({ mode, dates, onChange, id }) {
  const [open, setOpen] = useState(false);
  const [view, setView] = useState(() => firstOfMonth(dates[0] || todayISO()));
  const [rangeStart, setRangeStart] = useState(null);
  const rootRef = useRef(null);

  const selected = dates || [];
  const rawKind = String(mode).toLowerCase();
  // A stay selects a continuous start→end span just like a range.
  const kind = rawKind === 'stay' ? 'range' : rawKind;
  const today = todayISO();

  useEffect(() => {
    function closeOnOutsideClick(event) {
      if (rootRef.current && !rootRef.current.contains(event.target)) setOpen(false);
    }
    document.addEventListener('mousedown', closeOnOutsideClick);
    return () => document.removeEventListener('mousedown', closeOnOutsideClick);
  }, []);

  function toggleOpen() {
    if (!open && selected[0]) setView(firstOfMonth(selected[0]));
    setRangeStart(null);
    setOpen(!open);
  }

  function changeMonth(delta) {
    setView(new Date(view.getFullYear(), view.getMonth() + delta, 1));
  }

  function handleDay(iso) {
    if (kind === 'single') {
      onChange([iso]);
      setOpen(false);
      return;
    }

    if (kind === 'multiple') {
      const next = selected.includes(iso)
        ? selected.filter((date) => date !== iso)
        : [...selected, iso].sort();
      onChange(next);
      return;
    }

    // Range: first click sets the start, second click completes the range.
    if (!rangeStart && selected.length < 2) {
      setRangeStart(iso);
      onChange([iso]);
      return;
    }
    const start = rangeStart || selected[0];
    if (iso < start) {
      setRangeStart(iso);
      onChange([iso]);
      return;
    }
    setRangeStart(null);
    onChange(expandRange(start, iso));
    setOpen(false);
  }

  const year = view.getFullYear();
  const month = view.getMonth();
  const offset = (new Date(year, month, 1).getDay() + 6) % 7;
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const cells = [];
  for (let index = 0; index < offset; index += 1) cells.push(null);
  for (let day = 1; day <= daysInMonth; day += 1) cells.push(toISODate(new Date(year, month, day)));
  while (cells.length % 7 !== 0) cells.push(null);

  const rangeFrom = kind === 'range' ? rangeStart || selected[0] || null : null;
  const rangeTo = kind === 'range' && !rangeStart ? selected[selected.length - 1] || null : null;
  const hint = kind === 'multiple'
    ? 'Click dates to add/remove, e.g. 31 Dec and 02 Jan (alternate days).'
    : kind === 'range'
      ? rawKind === 'stay'
        ? rangeStart
          ? 'Now click the last day of the stay. One flat stay fare applies.'
          : 'Click the first day of the stay, then the last day.'
        : rangeStart
          ? 'Now click the end date — 2, 4 or more continuous days are supported.'
          : 'Click the start date, then the end date.'
      : 'Click a date to select it.';

  return (
    <div className="calendar-picker" ref={rootRef}>
      <button type="button" id={id} className="calendar-trigger" onClick={toggleOpen} aria-expanded={open}>
        <span>{labelFor(mode, selected)}</span>
        <span className="calendar-glyph"><Glyph path={CALENDAR_ICON} /></span>
      </button>

      {open && (
        <div className="calendar-popover">
          <div className="calendar-header">
            <button type="button" className="calendar-nav" onClick={() => changeMonth(-1)} aria-label="Previous month">
              <Glyph path={CHEVRON_LEFT} size={15} />
            </button>
            <strong>{view.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })}</strong>
            <button type="button" className="calendar-nav" onClick={() => changeMonth(1)} aria-label="Next month">
              <Glyph path={CHEVRON_RIGHT} size={15} />
            </button>
          </div>

          <div className="calendar-grid calendar-weekdays">
            {WEEKDAYS.map((day) => <span key={day}>{day}</span>)}
          </div>

          <div className="calendar-grid">
            {cells.map((iso, index) => {
              if (!iso) return <span key={'blank-' + index} />;
              const isSelected = selected.includes(iso);
              const isEdge = iso === rangeFrom || iso === rangeTo;
              const inRange = Boolean(rangeFrom && rangeTo && iso > rangeFrom && iso < rangeTo);
              const classes = [
                'calendar-day',
                isSelected ? 'selected' : '',
                isEdge ? 'edge' : '',
                inRange ? 'in-range' : '',
                iso === today ? 'today' : '',
              ].filter(Boolean).join(' ');

              return (
                <button
                  type="button"
                  key={iso}
                  className={classes}
                  onClick={() => handleDay(iso)}
                  aria-label={formatDate(iso)}
                >
                  {Number(iso.slice(8, 10))}
                </button>
              );
            })}
          </div>

          <div className="calendar-footer">{hint}</div>
        </div>
      )}
    </div>
  );
}
