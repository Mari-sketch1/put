import { SHAOCA } from './rules.js';

const endpoint = './api.php';
export async function api(action, payload) {
  const response = await fetch(endpoint + '?action=' + encodeURIComponent(action), {
    method: payload === undefined ? 'GET' : 'POST',
    headers: payload === undefined ? {} : { 'Content-Type': 'application/json' },
    body: payload === undefined ? undefined : JSON.stringify(payload),
    cache: 'no-store', credentials: 'same-origin', signal: AbortSignal.timeout(12000)
  });
  if (!response.headers.get('content-type')?.includes('application/json')) throw Error('Облако недоступно');
  const data = await response.json();
  if (!response.ok && response.status !== 409) throw Object.assign(Error(data.error ?? 'Ошибка облака'), { status: response.status });
  return data;
}
const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const ordered = value => Array.isArray(value) ? value.map(ordered) : isObject(value) ?
  Object.fromEntries(Object.keys(value).sort().map(key => [key, ordered(value[key])])) : value;
export const equal = (first, second) => JSON.stringify(ordered(first)) === JSON.stringify(ordered(second));

export function mergeSnapshots(base, local, remote) {
  const conflicts = [];
  function merge(previous, left, right, path) {
    if (equal(left, right) || equal(right, previous)) return left;
    if (equal(left, previous)) return right;
    if (path.length === 1 && path[0] === 'created') return left < right ? left : right;
    if (path[0] === 'logs' && path[2] === 'situations' && path.length === 4 &&
        Array.isArray(left) && Array.isArray(right) && (previous === undefined || Array.isArray(previous))) {
      const byId = list => Object.fromEntries(list.map(event => [event.id, event]));
      const events = Object.values(merge(byId(previous ?? []), byId(left), byId(right), [...path, 'records']));
      const actual = events.filter(event => event.status !== 'na');
      if (path[3] !== SHAOCA && !actual.length && events.length > 1) {
        conflicts.push(path.join(' / '));
        return left;
      }
      const applicable = path[3] === SHAOCA || !actual.length ? events : actual;
      return applicable.sort((a, b) => a.time.localeCompare(b.time) || a.id.localeCompare(b.id));
    }
    const isEntry = path[0] === 'logs' && path[2] === 'entries' && path.length === 4;
    if (isObject(left) && isObject(right) && (previous === undefined || isObject(previous)) && !isEntry) {
      const keys = new Set([...Object.keys(previous ?? {}), ...Object.keys(left), ...Object.keys(right)]);
      return Object.fromEntries([...keys].flatMap(key => {
        const value = merge(previous?.[key], left[key], right[key], [...path, key]);
        return value === undefined ? [] : [[key, value]];
      }));
    }
    conflicts.push(path.join(' / '));
    return left;
  }
  return { merged: merge(base, local, remote, []), conflicts };
}
