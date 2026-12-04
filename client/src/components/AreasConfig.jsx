import { useState } from 'react';

export default function AreasConfig({ areas, loading, error, eventName = 'this event', onAdd, onDelete }) {
  const [name, setName] = useState('');
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setFormError('Enter an area name.');
      return;
    }

    setSaving(true);
    setFormError('');
    try {
      const failure = await onAdd(trimmed);
      if (failure) setFormError(failure);
      else setName('');
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="card config-card">
      <div className="card-header">
        <div>
          <h2>Areas</h2>
          <p>Pickup areas for {eventName}. These become options in the Registration area dropdown for this event only.</p>
        </div>
        <span className="counter">{areas.length}</span>
      </div>

      {error && <div className="banner banner-error">{error}</div>}

      <form className="area-form" onSubmit={handleSubmit}>
        <div className="field">
          <label htmlFor="new-area">New area name</label>
          <input
            id="new-area"
            type="text"
            maxLength={100}
            placeholder="e.g. City Centre"
            value={name}
            onChange={(event) => {
              setName(event.target.value);
              setFormError('');
            }}
          />
          {formError && <span className="field-error">{formError}</span>}
        </div>
        <button type="submit" className="btn btn-primary" disabled={saving}>
          {saving ? 'Adding…' : '+ Add Area'}
        </button>
      </form>

      {loading ? (
        <p className="empty-state">Loading areas…</p>
      ) : areas.length === 0 ? (
        <p className="empty-state">No areas configured for {eventName} yet. Add one above.</p>
      ) : (
        <div className="table-wrap">
          <table className="data-table compact">
            <thead>
              <tr>
                <th>Area</th>
                <th>Added</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {areas.map((area) => (
                <tr key={area.id}>
                  <td><strong>{area.name}</strong></td>
                  <td className="muted">
                    {area.createdAt ? new Date(area.createdAt).toLocaleDateString('en-GB') : '—'}
                  </td>
                  <td className="actions-cell">
                    <button type="button" className="btn-small btn-danger" onClick={() => onDelete(area)}>
                      Delete
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
