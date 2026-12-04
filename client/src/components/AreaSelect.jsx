export default function AreaSelect({
  id,
  value,
  onChange,
  areas = [],
  placeholder = 'Select area',
  disabled = false,
}) {
  // Keep a stale value visible (e.g. while areas load) instead of showing a blank select.
  const known = areas.some((area) => area.name === value);
  const options = !value || known ? areas : [{ id: 'current', name: value }, ...areas];

  return (
    <select
      id={id}
      value={value || ''}
      onChange={(event) => onChange(event.target.value)}
      disabled={disabled}
    >
      <option value="">{placeholder}</option>
      {options.map((area) => (
        <option key={area.id} value={area.name}>{area.name}</option>
      ))}
    </select>
  );
}
