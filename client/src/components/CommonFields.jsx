import { useState } from 'react';
import Field from './Field.jsx';
import AreaSelect from './AreaSelect.jsx';
import JourneyDates from './JourneyDates.jsx';

export default function CommonFields({ values, onChange, areas = [], farePerDay, stayFare, eventKey }) {
  const [expanded, setExpanded] = useState(
    () => typeof window === 'undefined' || !window.matchMedia('(max-width: 620px)').matches
  );
  const update = (field) => (event) => onChange({ ...values, [field]: event.target.value });
  const updateDigits = (field, maxLength) => (event) =>
    onChange({
      ...values,
      [field]: event.target.value.replace(/\D/g, '').slice(0, maxLength),
    });
  const patch = (next) => onChange({ ...values, ...next });

  return (
    <section className="card">
      <div className="card-header">
        <div>
          <h2>Common details</h2>
          <p>Used to prefill every new passenger. You can change each value on the passenger itself.</p>
        </div>
        <div className="header-actions">
          <button
            type="button"
            className="common-toggle"
            onClick={() => setExpanded((open) => !open)}
            aria-expanded={expanded}
            aria-controls="common-defaults"
          >
            {expanded ? 'Hide defaults' : 'Show defaults'}
          </button>
          <span className="badge badge-muted">Defaults</span>
        </div>
      </div>

      <div id="common-defaults" className={`form-body ${expanded ? '' : 'is-collapsed'}`}>
        <div className="grid grid-2">
          <Field label="Contact" htmlFor="common-contact" hint="10-digit mobile number" required>
            <input
              id="common-contact"
              type="tel"
              inputMode="numeric"
              pattern="[0-9]*"
              maxLength={10}
              placeholder="9876543210"
              value={values.contact}
              onChange={updateDigits('contact', 10)}
            />
          </Field>

          <Field label="Area" htmlFor="common-area" hint="Pickup area or locality" required>
            <AreaSelect
              id="common-area"
              areas={areas}
              value={values.area}
              onChange={(area) => onChange({ ...values, area })}
            />
          </Field>
        </div>

        <JourneyDates
          mode={values.journeyMode}
          dates={values.journeyDates || []}
          onChange={patch}
          idPrefix="common-journey"
          farePerDay={farePerDay}
          stayFare={stayFare}
          eventKey={eventKey}
        />
      </div>
    </section>
  );
}
