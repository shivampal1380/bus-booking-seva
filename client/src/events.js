export const EVENT_KEYS = ['advance-sewa', 'sant-samagam'];
export const DEFAULT_EVENT_KEY = 'advance-sewa';

export const EVENTS = [
  {
    key: 'advance-sewa',
    name: 'Advance Sewa',
    shortName: 'Advance Sewa',
    kicker: 'Event 01',
    description: 'Advance registrations and journey bookings for the Advance Sewa event.',
    note: 'Existing registrations are available here.',
    tone: 'blue',
  },
  {
    key: 'sant-samagam',
    name: '60th Maharashtra Sant Samagam',
    shortName: 'Sant Samagam',
    kicker: 'Event 02',
    description: 'Separate registration desk for the 60th Maharashtra Sant Samagam.',
    note: 'Registrations for this event stay separate from Advance Sewa.',
    tone: 'teal',
  },
];

export function getEvent(eventKey) {
  return EVENTS.find((event) => event.key === eventKey) || null;
}

export function getEventName(eventKey) {
  return getEvent(eventKey)?.name || 'Advance Sewa';
}

export function eventSlug(eventKey) {
  return getEvent(eventKey)?.key || DEFAULT_EVENT_KEY;
}
