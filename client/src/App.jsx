import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from './api.js';
import { useLocalStorage } from './hooks/useLocalStorage.js';
import {
  applyPassengerPatch,
  buildInitialDraft,
  COMMON_KEYS,
  describeJourney,
  FARE_PER_DAY,
  fromRecord,
  STAY_FARE,
  toPayload,
  validatePassenger,
} from './utils/passenger.js';
import Login from './components/Login.jsx';
import EventSelect from './components/EventSelect.jsx';
import ConfirmDialog from './components/ConfirmDialog.jsx';
import CommonFields from './components/CommonFields.jsx';
import PassengerForm from './components/PassengerForm.jsx';
import PassengerList from './components/PassengerList.jsx';
import FareConfig from './components/FareConfig.jsx';
import AreasConfig from './components/AreasConfig.jsx';
import UsersConfig from './components/UsersConfig.jsx';
import JourneyDateReport from './components/JourneyDateReport.jsx';
import Dashboard from './components/Dashboard.jsx';
import { getEvent } from './events.js';

const DEFAULT_COMMON = { contact: '', area: '', journeyMode: 'Single', journeyDates: [] };

const NAV_ITEMS = [
  { key: 'dashboard', label: 'Dashboard', shortLabel: 'Home', icon: 'dashboard' },
  { key: 'registration', label: 'Registration', shortLabel: 'Register', icon: 'registration' },
  { key: 'reports', label: 'Reports', shortLabel: 'Reports', icon: 'reports' },
  { key: 'configuration', label: 'Configuration', shortLabel: 'Config', icon: 'configuration' },
  { key: 'users', label: 'Users', shortLabel: 'Users', icon: 'users' },
];

function Icon({ name, size = 18 }) {
  const paths = {
    dashboard: (
      <>
        <rect x="3" y="3" width="7" height="7" rx="1.5" />
        <rect x="14" y="3" width="7" height="7" rx="1.5" />
        <rect x="3" y="14" width="7" height="7" rx="1.5" />
        <rect x="14" y="14" width="7" height="7" rx="1.5" />
      </>
    ),
    registration: (
      <>
        <path d="M7 3h7l5 5v13H7z" />
        <path d="M14 3v5h5" />
        <path d="M10 12h6M10 16h6" />
      </>
    ),
    reports: (
      <>
        <path d="M4 20V10M10 20V4M16 20v-7" />
        <path d="M2 20h20" />
      </>
    ),
    configuration: (
      <>
        <path d="M4 7h9M17 7h3M4 17h3M11 17h9" />
        <circle cx="15" cy="7" r="2" />
        <circle cx="9" cy="17" r="2" />
      </>
    ),
    users: (
      <>
        <circle cx="9" cy="8" r="3" />
        <path d="M3.5 20a5.5 5.5 0 0 1 11 0" />
        <path d="M16 5.5a3 3 0 0 1 0 5.5" />
        <path d="M17 20a5.5 5.5 0 0 0-2-4.3" />
      </>
    ),
    logout: (
      <>
        <path d="M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4" />
        <path d="M10 8l-4 4 4 4M6 12h10" />
      </>
    ),
    menu: (
      <>
        <path d="M4 7h16M4 12h16M4 17h16" />
      </>
    ),
    close: (
      <>
        <path d="M6 6l12 12M18 6L6 18" />
      </>
    ),
  };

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
      {paths[name]}
    </svg>
  );
}

const PAGE_COPY = {
  dashboard: {
    label: 'Dashboard',
    title: 'Registration Dashboard',
    subtitle: 'See how registrations are building up for every journey date.',
  },
  registration: {
    label: 'Registration',
    title: 'Bus Booking',
    subtitle: 'Register passengers and manage their fare details.',
  },
  reports: {
    label: 'Reports',
    title: 'Journey Date Reports',
    subtitle: 'List the passengers travelling on a chosen date or date range.',
  },
  configuration: {
    label: 'Configuration',
    title: 'Configuration',
    subtitle: 'Manage fare per day and the pickup areas available during registration.',
  },
  users: {
    label: 'Users',
    title: 'User management',
    subtitle: 'Add login accounts and control who can administer the workspace.',
  },
};

export default function App() {
  const [common, setCommon] = useLocalStorage('bus-booking:common-fields', DEFAULT_COMMON);
  const [eventKey, setEventKey] = useLocalStorage('bus-booking:event-key', '');
  const cardCounter = useRef(0);
  const nameInputRef = useRef(null);
  const editNameRef = useRef(null);

  const makeCard = (source = common) => ({
    key: `card-${++cardCounter.current}`,
    passenger: buildInitialDraft(source),
    overrides: new Set(),
    errors: {},
  });

  const [cards, setCards] = useState(() => [makeCard()]);
  const [saved, setSaved] = useState([]);
  const [editCard, setEditCard] = useState(null);
  const [editingId, setEditingId] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [savedNextCursor, setSavedNextCursor] = useState(null);
  const [savedTotal, setSavedTotal] = useState(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const loadingMoreRef = useRef(false);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState(null);
  const [activeTab, setActiveTab] = useState('registration');
  const [menuOpen, setMenuOpen] = useState(false);
  const [areas, setAreas] = useState([]);
  const [areasLoading, setAreasLoading] = useState(true);
  const [areasError, setAreasError] = useState('');
  const [farePerDay, setFarePerDay] = useState(FARE_PER_DAY);
  const [stayFare, setStayFare] = useState(STAY_FARE);
  const [fareLoading, setFareLoading] = useState(true);
  const [fareError, setFareError] = useState('');
  const [users, setUsers] = useState([]);
  const [usersLoading, setUsersLoading] = useState(false);
  const [usersError, setUsersError] = useState('');
  const [authUser, setAuthUser] = useState(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [authError, setAuthError] = useState('');

  const isAdmin = authUser?.role === 'admin';
  const selectedEvent = getEvent(eventKey);
  const visibleNav = NAV_ITEMS.filter(
    (item) => !['configuration', 'users'].includes(item.key) || isAdmin
  );

  // A removed area must not stay selected in the common fields or any card.
  function clearStaleAreas(validAreas) {
    const names = new Set(validAreas.map((area) => area.name));
    const isValid = (value) => !value || names.has(value);

    setCommon((previous) => (isValid(previous.area) ? previous : { ...previous, area: '' }));

    const apply = (card) =>
      isValid(card.passenger.area)
        ? card
        : { ...card, passenger: { ...card.passenger, area: '' }, errors: {} };

    setCards((previous) => previous.map(apply));
    setEditCard((previous) =>
      previous && !isValid(previous.passenger.area)
        ? { ...previous, passenger: { ...previous.passenger, area: '' }, errors: {} }
        : previous
    );
  }

  useEffect(() => {
    let active = true;
    api.me()
      .then((data) => {
        if (active) setAuthUser(data.user);
      })
      .catch((err) => {
        if (active && err.status !== 401) {
          setAuthError(err.message || 'Unable to check the login session.');
        }
      })
      .finally(() => {
        if (active) setAuthChecked(true);
      });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!authUser || !selectedEvent) return undefined;
    let active = true;
    setLoading(true);
    setLoadingMore(false);
    loadingMoreRef.current = false;
    setSavedNextCursor(null);
    setSavedTotal(null);
    api.listPassengers(selectedEvent.key)
      .then((data) => {
        if (!active) return;
        setSaved(data.passengers || []);
        setSavedNextCursor(data.nextCursor || null);
        setSavedTotal(typeof data.total === 'number' ? data.total : null);
        setLoadError('');
      })
      .catch((err) => {
        if (active) setLoadError(err.message || 'Unable to load passengers.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [authUser, selectedEvent]);

  useEffect(() => {
    if (!authUser || !selectedEvent) return undefined;
    let active = true;
    setAreasLoading(true);
    setAreasError('');
    api.listAreas(selectedEvent.key)
      .then((data) => {
        if (!active) return;
        const loaded = data.areas || [];
        setAreas(loaded);
        setAreasError('');
        clearStaleAreas(loaded);
      })
      .catch((err) => {
        if (active) setAreasError(err.message || 'Unable to load areas.');
      })
      .finally(() => {
        if (active) setAreasLoading(false);
      });
    return () => { active = false; };
  }, [authUser, selectedEvent]);

  useEffect(() => {
    if (!authUser || !selectedEvent) return undefined;
    let active = true;
    setFareLoading(true);
    api.getFareConfig(selectedEvent.key)
      .then((data) => {
        if (!active) return;
        const value = Number(data.fareConfig?.farePerDay);
        const stayValue = Number(data.fareConfig?.stayFare);
        setFarePerDay(Number.isFinite(value) && value > 0 ? value : FARE_PER_DAY);
        setStayFare(Number.isFinite(stayValue) && stayValue > 0 ? stayValue : STAY_FARE);
        setFareError('');
      })
      .catch((err) => {
        if (active) setFareError(err.message || 'Unable to load fare configuration.');
      })
      .finally(() => {
        if (active) setFareLoading(false);
      });
    return () => { active = false; };
  }, [authUser, selectedEvent]);

  useEffect(() => {
    const allowed = authUser?.role === 'admin' && activeTab === 'users';
    if (!allowed) return undefined;

    let active = true;
    setUsersLoading(true);
    api.listUsers()
      .then((data) => {
        if (!active) return;
        setUsers(data.users || []);
        setUsersError('');
      })
      .catch((err) => {
        if (active) setUsersError(err.message || 'Unable to load users.');
      })
      .finally(() => {
        if (active) setUsersLoading(false);
      });
    return () => { active = false; };
  }, [authUser, activeTab]);

  useEffect(() => {
    if (!toast) return undefined;
    const timer = setTimeout(() => setToast(null), 4500);
    return () => clearTimeout(timer);
  }, [toast]);

  // On tablet, the sidebar becomes an off-canvas drawer toggled by the
  // hamburger button. Lock page scroll and close it with Escape while open.
  useEffect(() => {
    if (typeof document === 'undefined') return undefined;

    document.body.classList.toggle('menu-open', menuOpen);

    function handleKeyDown(event) {
      if (event.key === 'Escape') setMenuOpen(false);
    }

    if (menuOpen) document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.body.classList.remove('menu-open');
    };
  }, [menuOpen]);

  useEffect(() => {
    function handleUnauthorized() {
      setAuthUser(null);
      setEventKey('');
      setActiveTab('registration');
      setDeleteTarget(null);
      setMenuOpen(false);
    }
    window.addEventListener('auth:unauthorized', handleUnauthorized);
    return () => window.removeEventListener('auth:unauthorized', handleUnauthorized);
  }, []);

  useEffect(() => {
    if (cards.length > 1) nameInputRef.current?.focus();
  }, [cards.length]);

  const prevEditCardOpenRef = useRef(false);
  useEffect(() => {
    if (editCard && !prevEditCardOpenRef.current) {
      editNameRef.current?.focus();
    }
    prevEditCardOpenRef.current = Boolean(editCard);
  }, [editCard]);

  useEffect(() => {
    if (!editCard) return undefined;

    function handleKeyDown(event) {
      if (event.key === 'Escape' && !busy) closeEdit();
    }

    document.addEventListener('keydown', handleKeyDown);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [editCard, busy]);

  const notify = (type, message) => setToast({ type, message });

  function resetSavedPaging() {
    setSavedNextCursor(null);
    setSavedTotal(null);
    setLoadingMore(false);
    loadingMoreRef.current = false;
  }

  async function loadMorePassengers() {
    if (loadingMoreRef.current || !selectedEvent || !savedNextCursor) return;

    loadingMoreRef.current = true;
    setLoadingMore(true);
    try {
      const data = await api.listPassengers(selectedEvent.key, savedNextCursor);
      setSaved((previous) => {
        const seen = new Set(previous.map((item) => item.id));
        return [
          ...previous,
          ...(data.passengers || []).filter((item) => !seen.has(item.id)),
        ];
      });
      setSavedNextCursor(data.nextCursor || null);
      if (typeof data.total === 'number') setSavedTotal(data.total);
    } catch (err) {
      notify('error', err.message || 'Unable to load more passengers.');
    } finally {
      loadingMoreRef.current = false;
      setLoadingMore(false);
    }
  }

  async function handleLogin(username, password) {
    const { user } = await api.login(username, password);
    setLoading(true);
    setMenuOpen(false);
    setAreasLoading(true);
    setFareLoading(true);
    setFarePerDay(FARE_PER_DAY);
    setStayFare(STAY_FARE);
    setFareError('');
    setUsers([]);
    setUsersError('');
    setSaved([]);
    resetSavedPaging();
    setAreas([]);
    setActiveTab('registration');
    setAuthError('');
    setEventKey('');
    setDeleteTarget(null);
    setAuthUser(user);
  }

  async function handleLogout() {
    try {
      await api.logout();
    } catch {
      // The local session is cleared either way.
    }
    setAuthUser(null);
    setEventKey('');
    setActiveTab('registration');
    setToast(null);
    setMenuOpen(false);
    setSaved([]);
    resetSavedPaging();
    setAreas([]);
    setFarePerDay(FARE_PER_DAY);
    setStayFare(STAY_FARE);
    setFareLoading(false);
    setFareError('');
    setUsers([]);
    setUsersError('');
    setCards([makeCard(DEFAULT_COMMON)]);
    setCommon({ ...DEFAULT_COMMON });
    setEditCard(null);
    setEditingId(null);
    setDeleteTarget(null);
  }

  function handleSelectEvent(nextKey) {
    const event = getEvent(nextKey);
    if (!event) return;
    setEventKey(event.key);
    setMenuOpen(false);
    setActiveTab('registration');
    setSaved([]);
    resetSavedPaging();
    setLoadError('');
    setLoading(true);
    setFarePerDay(FARE_PER_DAY);
    setStayFare(STAY_FARE);
    setFareLoading(true);
    setFareError('');
    setCards([makeCard(common)]);
    setEditCard(null);
    setEditingId(null);
    setDeleteTarget(null);
  }

  function handleChangeEvent() {
    setEventKey('');
    setMenuOpen(false);
    setActiveTab('registration');
    setSaved([]);
    resetSavedPaging();
    setLoadError('');
    setLoading(false);
    setFarePerDay(FARE_PER_DAY);
    setStayFare(STAY_FARE);
    setFareLoading(false);
    setFareError('');
    setCommon({ ...DEFAULT_COMMON });
    setCards([makeCard(DEFAULT_COMMON)]);
    setEditCard(null);
    setEditingId(null);
    setDeleteTarget(null);
  }

  const handleEdit = useCallback((passenger) => {
    setEditCard({
      key: 'edit-card',
      passenger: fromRecord(passenger),
      overrides: new Set(COMMON_KEYS),
      errors: {},
    });
    setEditingId(passenger.id);
  }, []);

  const requestDeletePassenger = useCallback((passenger) => {
    setDeleteTarget({
      type: 'passenger',
      id: passenger.id,
      name: passenger.name,
      title: 'Delete passenger?',
      message: `Delete "${passenger.name}"? This removes the passenger, all journey dates and fare records from ${selectedEvent.name}.`,
      details: `${passenger.contact} · ${describeJourney(passenger.journeyMode, passenger.journeyDates)}`,
      confirmLabel: 'Delete passenger',
    });
  }, [selectedEvent]);

  if (!authChecked) return <div className="app-loading">Checking session…</div>;
  if (!authUser) return <Login onLogin={handleLogin} notice={authError} />;
  if (!selectedEvent) {
    return (
      <EventSelect
        user={authUser}
        onSelect={handleSelectEvent}
        onLogout={handleLogout}
      />
    );
  }

  function handleCommonChange(next) {
    const changed = Object.keys(next).filter((key) =>
      key === 'journeyDates'
        ? JSON.stringify(next[key]) !== JSON.stringify(common[key])
        : next[key] !== common[key]
    );
    setCommon(next);
    if (editCard || changed.length === 0) return;
    const journeyChanged = changed.some((key) => key === 'journeyMode' || key === 'journeyDates');

    setCards((previous) =>
      previous.map((card) => {
        const patch = {};
        changed.forEach((key) => {
          if (!card.overrides.has(key)) patch[key] = next[key];
        });
        if (journeyChanged && !card.overrides.has('journeyMode') && !card.overrides.has('journeyDates')) {
          patch.journeyMode = next.journeyMode;
          patch.journeyDates = [...(next.journeyDates || [])];
        }
        if (patch.journeyDates) patch.journeyDates = [...patch.journeyDates];
        if (!Object.keys(patch).length) return card;
        return { ...card, passenger: applyPassengerPatch(card.passenger, patch) };
      })
    );
  }

  function updatePassenger(cardKey, patch) {
    const apply = (card) => {
      if (card.key !== cardKey) return card;
      const changedCommon = Object.keys(patch).filter((key) => COMMON_KEYS.includes(key));
      const overridden = new Set(card.overrides);
      changedCommon.forEach((key) => overridden.add(key));
      if (changedCommon.some((key) => key === 'journeyMode' || key === 'journeyDates')) {
        overridden.add('journeyMode');
        overridden.add('journeyDates');
      }
      return {
        ...card,
        passenger: applyPassengerPatch(card.passenger, patch),
        overrides: overridden,
        errors: {},
      };
    };

    if (editCard) setEditCard((previous) => (previous ? apply(previous) : previous));
    else setCards((previous) => previous.map(apply));
  }

  function handleAddMore() {
    setCards((previous) => [...previous, makeCard()]);
  }

  function removeCard(cardKey) {
    setCards((previous) =>
      previous.length === 1 ? [makeCard()] : previous.filter((card) => card.key !== cardKey)
    );
  }

  function clearAll() {
    setCards([makeCard(DEFAULT_COMMON)]);
    setCommon({ ...DEFAULT_COMMON });
  }

  async function handleSave() {
    const checks = cards.map((card) => validatePassenger(card.passenger));
    if (checks.some((errors) => Object.keys(errors).length)) {
      setCards((previous) => previous.map((card, index) => ({ ...card, errors: checks[index] })));
      notify('error', 'Fix the highlighted fields before saving.');
      return;
    }

    setBusy(true);
    try {
      const { passengers } = await api.savePassengers(
        cards.map((card) => toPayload(card.passenger, selectedEvent.key))
      );
      setSaved((previous) => [...passengers, ...previous]);
      setSavedTotal((current) =>
        typeof current === 'number' ? current + passengers.length : current
      );
      setCommon({ ...DEFAULT_COMMON });
      setCards([makeCard(DEFAULT_COMMON)]);
      notify('success', `${passengers.length} passenger${passengers.length === 1 ? '' : 's'} saved successfully.`);
    } catch (err) {
      const details = err.details || {};
      setCards((previous) => previous.map((card, index) => ({ ...card, errors: details[index] || {} })));
      notify('error', err.message || 'Unable to save passengers.');
    } finally {
      setBusy(false);
    }
  }

  function closeEdit() {
    setEditCard(null);
    setEditingId(null);
  }

  async function handleUpdate() {
    const found = validatePassenger(editCard.passenger);
    if (Object.keys(found).length) {
      setEditCard((previous) => ({ ...previous, errors: found }));
      notify('error', 'Fix the highlighted fields before updating.');
      return;
    }

    setBusy(true);
    try {
      const { passenger } = await api.updatePassenger(
        editingId,
        toPayload(editCard.passenger, selectedEvent.key)
      );
      setSaved((previous) => previous.map((item) => (item.id === passenger.id ? passenger : item)));
      closeEdit();
      notify('success', 'Passenger updated successfully.');
    } catch (err) {
      setEditCard((previous) => ({ ...previous, errors: err.details || {} }));
      notify('error', err.message || 'Unable to update passenger.');
    } finally {
      setBusy(false);
    }
  }

  function handleReportPassengerUpdated(passenger) {
    setSaved((previous) => {
      const exists = previous.some((item) => item.id === passenger.id);
      return exists
        ? previous.map((item) => (item.id === passenger.id ? passenger : item))
        : [passenger, ...previous];
    });
    setEditCard((previous) =>
      previous && editingId === passenger.id
        ? { ...previous, passenger: fromRecord(passenger), errors: {} }
        : previous
    );
  }

  function handleReportPassengerDeleted(id) {
    setSaved((previous) => previous.filter((item) => item.id !== id));
    setSavedTotal((current) =>
      typeof current === 'number' ? Math.max(0, current - 1) : current
    );
    if (editingId === id) closeEdit();
  }

  async function handleAddArea(name) {
    try {
      const { area } = await api.createArea(name, selectedEvent.key);
      setAreas((previous) => [...previous, area].sort((a, b) => a.name.localeCompare(b.name)));
      setAreasError('');
      notify('success', `Area "${area.name}" added.`);
      return null;
    } catch (err) {
      const message = err.message || 'Unable to add area.';
      notify('error', message);
      return message;
    }
  }

  async function handleSaveFare(amount, stayAmount) {
    try {
      const { fareConfig } = await api.updateFareConfig(selectedEvent.key, amount, stayAmount);
      const value = Number(fareConfig?.farePerDay);
      const stayValue = Number(fareConfig?.stayFare);
      setFarePerDay(Number.isFinite(value) && value > 0 ? value : amount);
      setStayFare(Number.isFinite(stayValue) && stayValue > 0 ? stayValue : stayAmount);
      setFareError('');
      notify(
        'success',
        `Fares updated — ₹${Number(amount).toFixed(2)} per day, ₹${Number(stayAmount).toFixed(2)} flat stay.`
      );
      return null;
    } catch (err) {
      const message = err.message || 'Unable to update fare configuration.';
      setFareError(message);
      notify('error', message);
      return message;
    }
  }

  async function handleAddUser(payload) {
    try {
      const { user } = await api.createUser(payload);
      setUsers((previous) =>
        [...previous, user].sort((a, b) => a.username.localeCompare(b.username))
      );
      setUsersError('');
      notify('success', `User "${user.username}" added.`);
      return null;
    } catch (err) {
      const message = err.message || 'Unable to add user.';
      notify('error', message);
      return message;
    }
  }

  function requestDeleteUser(user) {
    setDeleteTarget({
      type: 'user',
      id: user.id,
      name: user.username,
      title: 'Delete user?',
      message: `Delete the login account "${user.username}"?`,
      details: 'They will no longer be able to sign in. Existing sessions stay active until logout.',
      confirmLabel: 'Delete user',
    });
  }

  function requestDeleteArea(area) {
    setDeleteTarget({
      type: 'area',
      id: area.id,
      name: area.name,
      title: 'Delete area?',
      message: `Delete area "${area.name}" from Configuration?`,
      details: 'Passengers already saved with this area will keep it in their records.',
      confirmLabel: 'Delete area',
    });
  }

  async function handleConfirmDelete() {
    const target = deleteTarget;
    if (!target || deleteBusy) return;

    setDeleteBusy(true);
    try {
      if (target.type === 'passenger') {
        await api.deletePassenger(target.id);
        setSaved((previous) => previous.filter((item) => item.id !== target.id));
        setSavedTotal((current) =>
          typeof current === 'number' ? Math.max(0, current - 1) : current
        );
        if (editingId === target.id) closeEdit();
        notify('success', 'Passenger deleted.');
      } else if (target.type === 'user') {
        await api.deleteUser(target.id);
        setUsers((previous) => previous.filter((item) => item.id !== target.id));
        notify('success', `User "${target.name}" deleted.`);
      } else {
        await api.deleteArea(target.id, selectedEvent.key);
        const next = areas.filter((item) => item.id !== target.id);
        setAreas(next);
        clearStaleAreas(next);
        notify('success', `Area "${target.name}" deleted.`);
      }
      setDeleteTarget(null);
    } catch (err) {
      notify('error', err.message || `Unable to delete ${target.type}.`);
    } finally {
      setDeleteBusy(false);
    }
  }

  return (
    <div className="app-shell">
      {menuOpen && (
        <div
          className="menu-backdrop"
          onClick={() => setMenuOpen(false)}
          aria-hidden="true"
        />
      )}
      <aside id="app-sidebar" className={`sidebar${menuOpen ? ' sidebar-open' : ''}`}>
        <button
          type="button"
          className="sidebar-close"
          onClick={() => setMenuOpen(false)}
          aria-label="Close menu"
        >
          <Icon name="close" size={18} />
        </button>
        <div className="sidebar-brand">
          <span className="brand-mark">BB</span>
          <div>
            <strong>Bus Booking</strong>
            <small>Passenger management</small>
          </div>
        </div>

        <nav className="side-nav" aria-label="Main menu">
          {visibleNav.map((item) => (
            <button
              key={item.key}
              type="button"
              className={activeTab === item.key ? 'active' : ''}
              onClick={() => {
                setActiveTab(item.key);
                setMenuOpen(false);
              }}
              aria-current={activeTab === item.key ? 'page' : undefined}
            >
              <span className="nav-icon"><Icon name={item.icon} /></span>
              <span className="nav-label">{item.label}</span>
              <span className="nav-label-short">{item.shortLabel || item.label}</span>
              {item.key === 'registration' && <span className="nav-count">{cards.length}</span>}
              {item.key === 'dashboard' && (
                <span className="nav-count">{savedTotal ?? saved.length}</span>
              )}
              {item.key === 'configuration' && <span className="nav-count">{areas.length}</span>}
            </button>
          ))}
        </nav>

        <div className="sidebar-account">
          <div className="sidebar-user">
            <span className="user-avatar" aria-hidden="true">
              {authUser.username.slice(0, 1).toUpperCase()}
            </span>
            <span className="user-meta">
              <strong>{authUser.username}</strong>
              <small>{authUser.label}</small>
            </span>
          </div>
          <button type="button" className="sidebar-logout" onClick={handleLogout} aria-label="Log out">
            <Icon name="logout" size={16} />
            <span>Log out</span>
          </button>
        </div>

        <div className="sidebar-footer">
          {isAdmin
            ? 'Select a section to manage bookings, reports and areas.'
            : 'Register passengers and check journey reports.'}
        </div>
      </aside>

      <div className="app-main">
        <header className="app-header">
          <div className="header-lead">
            <button
              type="button"
              className="menu-toggle"
              onClick={() => setMenuOpen((open) => !open)}
              aria-label={menuOpen ? 'Close menu' : 'Open menu'}
              aria-expanded={menuOpen}
              aria-controls="app-sidebar"
            >
              <Icon name={menuOpen ? 'close' : 'menu'} size={20} />
            </button>
            <div>
              <span className="app-eyebrow">
                Workspace / {selectedEvent.shortName} / {PAGE_COPY[activeTab].label}
              </span>
              <h1>{PAGE_COPY[activeTab].title}</h1>
              <p>{PAGE_COPY[activeTab].subtitle}</p>
            </div>
          </div>
          <div className="header-tools">
            <div className="header-event" title={selectedEvent.name}>
              <span className="header-event-label">Event</span>
              <strong>{selectedEvent.shortName}</strong>
              <button type="button" onClick={handleChangeEvent}>Change</button>
            </div>
            <span className="header-date">
              {new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}
            </span>
            {toast && (
              <div className={`toast toast-${toast.type}`} role="status">
                {toast.message}
              </div>
            )}
          </div>
        </header>

      {activeTab === 'registration' && loadError && (
        <div className="banner banner-error">
          {loadError} — make sure the API is running and the database is set up.
        </div>
      )}

      {activeTab === 'dashboard' ? (
        <main className="config-layout">
          <div className="column">
            <Dashboard eventKey={selectedEvent.key} eventName={selectedEvent.name} />
          </div>
        </main>
      ) : activeTab === 'registration' ? (
      <main className="layout">
        <div className="column">
          <CommonFields
            values={common}
            onChange={handleCommonChange}
            areas={areas}
            farePerDay={farePerDay}
            stayFare={stayFare}
            eventKey={selectedEvent.key}
          />

          <div className="cards-stack">
            {cards.map((card, index) => (
              <section className="card passenger-card" key={card.key}>
                <div className="card-header">
                  <div>
                    <h2>Passenger {index + 1}</h2>
                    <p>Entered details stay in this card when you add another passenger.</p>
                  </div>
                  <>
                    <span className="badge badge-muted">Card {index + 1}</span>
                    <button
                      type="button"
                      className="btn-small btn-danger"
                      onClick={() => removeCard(card.key)}
                      disabled={busy}
                    >
                      Remove
                    </button>
                  </>
                </div>

                <PassengerForm
                  passenger={card.passenger}
                  errors={card.errors}
                  onChange={(field, value) => updatePassenger(card.key, { [field]: value })}
                  onPatch={(patch) => updatePassenger(card.key, patch)}
                  idPrefix={card.key}
                  areas={areas}
                  farePerDay={farePerDay}
                  stayFare={stayFare}
                  eventKey={selectedEvent.key}
                  nameInputRef={card.key === cards[cards.length - 1].key ? nameInputRef : undefined}
                />
              </section>
            ))}
          </div>

          <div className="actions actions-global">
            <button type="button" className="btn btn-primary" onClick={handleSave} disabled={busy}>
              {busy ? 'Saving…' : `Save ${cards.length} Passenger${cards.length === 1 ? '' : 's'}`}
            </button>
            <button type="button" className="btn btn-secondary" onClick={handleAddMore} disabled={busy}>
              + Add More Passenger
            </button>
            <button type="button" className="btn btn-link" onClick={clearAll} disabled={busy}>
              Clear All
            </button>
          </div>
        </div>

        <div className="column">
          <PassengerList
            passengers={saved}
            loading={loading}
            loadingMore={loadingMore}
            hasMore={Boolean(savedNextCursor)}
            total={savedTotal}
            onLoadMore={loadMorePassengers}
            onEdit={handleEdit}
            onDelete={requestDeletePassenger}
            editingId={editingId}
            canEdit={isAdmin}
            eventName={selectedEvent.name}
          />
        </div>
      </main>
      ) : activeTab === 'reports' ? (
        <main className="report-layout">
          <JourneyDateReport
            areas={areas}
            canEdit={isAdmin}
            eventKey={selectedEvent.key}
            eventName={selectedEvent.name}
            farePerDay={farePerDay}
            stayFare={stayFare}
            onPassengerUpdated={handleReportPassengerUpdated}
            onPassengerDeleted={handleReportPassengerDeleted}
          />
        </main>
      ) : activeTab === 'users' ? (
        <main className="config-layout">
          <div className="column">
            <UsersConfig
              users={users}
              loading={usersLoading}
              error={usersError}
              currentUsername={authUser.username}
              onAdd={handleAddUser}
              onDelete={requestDeleteUser}
            />
          </div>
        </main>
      ) : (
        <main className="config-layout">
          <div className="column">
            <FareConfig
              farePerDay={farePerDay}
              stayFare={stayFare}
              loading={fareLoading}
              error={fareError}
              eventName={selectedEvent.name}
              onSave={handleSaveFare}
            />
            <AreasConfig
              areas={areas}
              loading={areasLoading}
              error={areasError}
              eventName={selectedEvent.name}
              onAdd={handleAddArea}
              onDelete={requestDeleteArea}
            />
          </div>
        </main>
      )}
      </div>

      {editCard && (
        <div
          className="modal-backdrop"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !busy) closeEdit();
          }}
        >
          <div
            className="modal-card"
            role="dialog"
            aria-modal="true"
            aria-labelledby="registration-edit-title"
          >
            <div className="modal-head">
              <div>
                <h2 id="registration-edit-title">Edit passenger</h2>
                <p>Update passenger details, journey dates and fare information.</p>
              </div>
              <button
                type="button"
                className="modal-close"
                onClick={closeEdit}
                disabled={busy}
                aria-label="Close edit dialog"
              >
                ×
              </button>
            </div>

            <form onSubmit={(event) => { event.preventDefault(); handleUpdate(); }}>
              <div className="modal-body">
                <PassengerForm
                  passenger={editCard.passenger}
                  errors={editCard.errors}
                  onChange={(field, value) => updatePassenger('edit-card', { [field]: value })}
                  onPatch={(patch) => updatePassenger('edit-card', patch)}
                  idPrefix="registration-edit"
                  areas={areas}
                  farePerDay={farePerDay}
                  stayFare={stayFare}
                  eventKey={selectedEvent.key}
                  nameInputRef={editNameRef}
                />
              </div>

              <div className="modal-actions">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={closeEdit}
                  disabled={busy}
                >
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={busy}>
                  {busy ? 'Saving…' : 'Save changes'}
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
        busy={deleteBusy}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
