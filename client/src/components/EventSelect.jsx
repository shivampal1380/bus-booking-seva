import { EVENTS } from '../events.js';

function EventMark({ tone, children }) {
  return <span className={`event-mark event-mark-${tone}`}>{children}</span>;
}

export default function EventSelect({ user, currentEvent = null, onSelect, onLogout }) {
  return (
    <div className="event-select-screen">
      <div className="event-select-shell">
        <header className="event-select-top">
          <div className="event-select-brand">
            <span className="brand-mark">BB</span>
            <div>
              <strong>Bus Booking</strong>
              <small>Passenger management</small>
            </div>
          </div>

          <div className="event-select-account">
            <span className="event-select-user">
              <span className="user-avatar" aria-hidden="true">
                {(user?.username || '?').slice(0, 1).toUpperCase()}
              </span>
              <span className="user-meta">
                <strong>{user?.username}</strong>
                <small>{user?.label}</small>
              </span>
            </span>
            <button type="button" className="btn btn-secondary btn-small" onClick={onLogout}>
              Log out
            </button>
          </div>
        </header>

        <main className="event-select-main">
          <div className="event-select-intro">
            <span className="app-eyebrow">
              {currentEvent ? 'Current event' : 'Choose a registration desk'}
            </span>
            <h1>{currentEvent ? currentEvent.name : 'Which event are you registering for?'}</h1>
            <p>
              {currentEvent
                ? 'Switch events any time. Each event keeps its own passenger registrations, fares and reports.'
                : 'Select an event to open its registration form. Passenger records, journey dates and fares are kept separate for each event.'}
            </p>
          </div>

          <div className="event-grid">
            {EVENTS.map((event) => {
              const active = currentEvent?.key === event.key;
              return (
                <button
                  key={event.key}
                  type="button"
                  className={`event-card${active ? ' event-card-active' : ''}`}
                  onClick={() => onSelect(event.key)}
                  aria-current={active ? 'true' : undefined}
                >
                  <div className="event-card-top">
                    <EventMark tone={event.tone}>
                      {event.key === 'advance-sewa' ? 'AS' : 'SS'}
                    </EventMark>
                    <span className={`badge ${active ? 'badge-success' : 'badge-muted'}`}>
                      {active ? 'Selected' : event.kicker}
                    </span>
                  </div>

                  <div className="event-card-body">
                    <h2>{event.name}</h2>
                    <p>{event.description}</p>
                  </div>

                  <ul className="event-card-points">
                    <li>Separate passenger register</li>
                    <li>Date-wise reports and Excel export</li>
                    <li>Fare tracking for this event only</li>
                  </ul>

                  <div className="event-card-footer">
                    <span>{event.note}</span>
                    <strong>{active ? 'Continue' : 'Open event'} <span aria-hidden="true">→</span></strong>
                  </div>
                </button>
              );
            })}
          </div>

          <div className="event-select-footer">
            <span>Advance Sewa and 60th Maharashtra Sant Samagam registrations never merge.</span>
            <span>{user?.label} access</span>
          </div>
        </main>
      </div>
    </div>
  );
}
