export const WEEKDAYS = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];
const dayMs = 86400000;
export const dateKey = (date = new Date()) => [
  date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')
].join('-');
export const parseDay = key => new Date(key + 'T12:00:00Z');
const isoDay = date => date.toISOString().slice(0, 10);
export const isDay = key => typeof key === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(key) &&
  Number(key.slice(0, 4)) >= 1900 && Number.isFinite(+parseDay(key)) && isoDay(parseDay(key)) === key;
export const isTime = value => typeof value === 'string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value);
export const shiftDay = (key, delta) => isoDay(new Date(+parseDay(key) + delta * dayMs));
export const dayDistance = (from, to) => Math.round((+parseDay(to) - +parseDay(from)) / dayMs);
export const weekday = key => (parseDay(key).getUTCDay() + 6) % 7;
export const weekStart = key => shiftDay(key, -weekday(key));
export const monthStart = key => key.slice(0, 7) + '-01';
export function shiftMonth(key, count) {
  const date = parseDay(monthStart(key));
  date.setUTCMonth(date.getUTCMonth() + count);
  return isoDay(date);
}
export const monthEnd = key => shiftDay(shiftMonth(key, 1), -1);
export const range = (from, to) => Array.from({ length: Math.max(0, dayDistance(from, to) + 1) }, (_, index) => shiftDay(from, index));
const format = options => new Intl.DateTimeFormat('ru-RU', { timeZone: 'UTC', ...options });
const longDate = format({ day: 'numeric', month: 'long', weekday: 'long' });
const shortDate = format({ day: 'numeric', month: 'short' });
const calendarDate = format({ day: 'numeric', month: 'long' });
const monthDate = format({ month: 'long', year: 'numeric' });
export const formatDay = key => longDate.format(parseDay(key));
export const formatShort = key => shortDate.format(parseDay(key));
export const formatDate = key => calendarDate.format(parseDay(key));
export const formatMonth = key => monthDate.format(parseDay(key));
export const localTime = (date = new Date()) => new Intl.DateTimeFormat('ru-RU', {
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
}).format(date);
export const zone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
