import { BY_ID, CORE, QUICK, PLAN_MODES, TEXT_LIMIT, SHAOCA, SHAOCA_EVENTS, SHAOCA_PRACTICES } from './rules.js';
import { dateKey, isDay, isTime, localTime, zone } from './dates.js';
import { due, isQuota, scheduleAt } from './schedule.js';

export const VERSION = 2;
export const STATUSES = ['done', 'partial', 'missed', 'na', 'empty'];
const emptyEntry = Object.freeze({ status: 'empty', count: 0, note: '', times: Object.freeze([]) });
export const dayLog = (state, key) => state.logs[key] ?? { entries: {}, situations: {}, note: '', closed: false };
export const entry = (state, key, id) => dayLog(state, key).entries[id] ?? emptyEntry;
export const events = (state, key, id) => dayLog(state, key).situations[id] ?? [];
export const initialState = (today = dateKey()) => ({
  version: VERSION, created: today, logs: {}, spiritualDates: {}, reviews: {}, pauses: {}, timer: null,
  settings: {
    schedules: {}, core: [...CORE], quick: [...QUICK], quests: {},
    reminders: { enabled: false, morning: '05:20', evening: '20:30', quietStart: '22:00', quietEnd: '05:00' },
    animate: true, rewards: true
  }
});

export const timeStamp = (time = localTime()) => ({ time, zone: zone(), recordedAt: new Date().toISOString() });
const legacyStamp = key => ({ time: '00:00', zone: 'Неизвестно', recordedAt: key + 'T12:00:00Z', legacyTime: true });
const canEdit = (key, today) => isDay(key) && key <= today;
function mutableDay(state, key) {
  state.created = key < state.created ? key : state.created;
  return state.logs[key] ??= { entries: {}, situations: {}, note: '', closed: false, zone: zone() };
}
function startEntry(state, key, id, today) {
  if (!canEdit(key, today) || !BY_ID[id]) return null;
  const { mode } = scheduleAt(state, id, key);
  if (['off', 'reference', 'linked', 'event'].includes(mode)) return null;
  return mutableDay(state, key);
}
export function updateEntry(state, key, id, patch, today = dateKey()) {
  const log = startEntry(state, key, id, today);
  if (!log) return false;
  const next = { ...entry(state, key, id), ...patch, ...timeStamp(patch.time) };
  if (next.status === 'empty' && !next.note && !next.count) delete log.entries[id];
  else log.entries[id] = next;
  if (log.closed && !hasReflection(state, key)) log.closed = false;
  return true;
}
export function changeCount(state, key, id, count, time = localTime(), today = dateKey()) {
  if (!BY_ID[id] || !Number.isInteger(count) || count < 0 || count > 1440) return false;
  const current = entry(state, key, id);
  const target = scheduleAt(state, id, key).target;
  const times = BY_ID[id].unit === 'minutes' ? [] : current.times.slice(0, count);
  if (BY_ID[id].unit !== 'minutes') {
    while (times.length < Math.min(current.count, count)) times.push(legacyStamp(key));
    while (times.length < count) times.push(timeStamp(time));
  }
  return updateEntry(state, key, id, {
    count, target, times, time, status: count >= target ? 'done' : count ? 'partial' : 'empty'
  }, today);
}
export function setStatus(state, key, id, status, today = dateKey()) {
  if (!BY_ID[id] || !STATUSES.includes(status)) return false;
  const { target } = scheduleAt(state, id, key);
  if (target > 1 && status === 'done') return false;
  const current = entry(state, key, id);
  const partial = status === 'partial' ? Math.min(current.count, target - 1) : 0;
  return updateEntry(state, key, id, {
    status, target,
    count: status === 'done' ? 1 : partial,
    times: status === 'done' ? (current.times.length ? current.times : [timeStamp()]) : current.times.slice(0, partial)
  }, today);
}
export function editTime(state, key, id, index, time, today = dateKey()) {
  const times = [...entry(state, key, id).times];
  if (!times[index] || !isTime(time)) return false;
  times[index] = { ...times[index], time, legacyTime: false };
  return updateEntry(state, key, id, { times }, today);
}
export function shaocaOccurrences(state, key) {
  if (scheduleAt(state, SHAOCA, key).mode !== 'event') return [];
  const practices = Object.keys(SHAOCA_PRACTICES).flatMap(id => {
    const record = entry(state, key, id);
    return Array.from({ length: record.count }, (_, index) => {
      const stamp = record.times[index];
      return { practice: id, index, occasion: id, time: stamp?.legacyTime ? null : stamp?.time,
        status: stamp?.shaoca ?? 'empty' };
    });
  });
  return [...practices, ...events(state, key, SHAOCA)]
    .sort((a, b) => (a.time ?? '').localeCompare(b.time ?? ''));
}
export function markPracticeShaoca(state, key, id, index, status, today = dateKey()) {
  if (!Object.hasOwn(SHAOCA_PRACTICES, id) || !Number.isInteger(index) || index < 0 ||
      !STATUSES.includes(status) || scheduleAt(state, SHAOCA, key).mode !== 'event') return false;
  const record = entry(state, key, id);
  if (index >= record.count) return false;
  const times = [...record.times];
  while (times.length <= index) times.push(legacyStamp(key));
  times[index] = { ...times[index], shaoca: status };
  return updateEntry(state, key, id, { times }, today);
}
export function saveEvent(state, key, id, data, today = dateKey()) {
  if (!canEdit(key, today) || !BY_ID[id] || scheduleAt(state, id, key).mode !== 'event') return false;
  const isShaoca = id === SHAOCA;
  if (!STATUSES.includes(data.status) || (!isShaoca && data.status === 'empty') || !isTime(data.time)) return false;
  if (isShaoca && !Object.hasOwn(SHAOCA_EVENTS, data.occasion)) return false;
  const log = mutableDay(state, key);
  const existing = events(state, key, id);
  const actual = existing.filter(event => event.id !== data.id && (isShaoca || event.status !== 'na'));
  if (!isShaoca && data.status === 'na' && actual.length) return false;
  log.situations[id] = [...actual, {
    id: data.id || crypto.randomUUID(), status: data.status, note: data.note.slice(0, TEXT_LIMIT), ...timeStamp(data.time),
    ...(isShaoca ? { occasion: data.occasion } : {})
  }].sort((a, b) => a.time.localeCompare(b.time));
  return true;
}
export function deleteEvent(state, key, id, eventId, today = dateKey()) {
  if (!canEdit(key, today) || !state.logs[key]?.situations[id]) return false;
  state.logs[key].situations[id] = events(state, key, id).filter(event => event.id !== eventId);
  if (state.logs[key].closed && !hasReflection(state, key)) state.logs[key].closed = false;
  return true;
}
export const significant = note => /[\p{L}\p{N}]/u.test(note.trim()) && note.trim().length >= 3;
export function hasReflection(state, key) {
  const log = dayLog(state, key);
  if (significant(log.note)) return true;
  return Object.entries(log.entries).some(([id, record]) => scheduleAt(state, id, key).mode === 'reflection' &&
    (['done', 'partial', 'missed'].includes(record.status) || significant(record.note))) ||
    Object.values(log.situations).flat().some(record => !['na', 'empty'].includes(record.status) || significant(record.note));
}
export function writeJournal(state, key, note, today = dateKey()) {
  if (!canEdit(key, today)) return false;
  const log = mutableDay(state, key);
  log.note = note.slice(0, TEXT_LIMIT);
  if (log.closed && !hasReflection(state, key)) log.closed = false;
  return true;
}
export function closeDay(state, key, closed, today = dateKey()) {
  if (!canEdit(key, today) || (closed && !hasReflection(state, key))) return false;
  mutableDay(state, key).closed = closed;
  return true;
}
export const hasLog = (state, key) => {
  const log = dayLog(state, key);
  return Boolean(log.closed || log.note.trim() || Object.keys(log.entries).length || Object.values(log.situations).some(list => list.length));
};

function rollUp(values) {
  const relevant = values.filter(status => !['off', 'na', 'reference', 'unscheduled'].includes(status));
  if (!relevant.length) return values.includes('na') ? 'na' : 'unscheduled';
  if (relevant.every(status => status === 'empty')) return 'empty';
  if (relevant.every(status => status === 'done')) return 'done';
  if (relevant.every(status => status === 'missed')) return 'missed';
  return 'partial';
}
const minuteOfDay = time => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));
function slotStatus(state, key) {
  const base = statusOf(state, key, 'sadhana');
  if (['na', 'off', 'empty', 'unscheduled'].includes(base)) return base;
  const { slots, target } = scheduleAt(state, 'sadhana', key);
  const unmatched = entry(state, key, 'sadhana').times.filter(item => !item.legacyTime)
    .map(item => minuteOfDay(item.time)).sort((a, b) => a - b);
  if (slots.length !== target) return 'partial';
  const matches = slots.map(minuteOfDay).sort((a, b) => a - b).filter(start => {
    const index = unmatched.findIndex(value => value >= start && value < start + 60);
    if (index < 0) return false;
    unmatched.splice(index, 1);
    return true;
  }).length;
  return matches === target ? 'done' : matches ? 'partial' : 'missed';
}
export function statusOf(state, key, id) {
  const task = BY_ID[id];
  if (task.relationship === 'journal') return significant(dayLog(state, key).note) ? 'done' : 'empty';
  if (task.relationship === 'timing') return slotStatus(state, key);
  if (task.mode === 'linked') {
    const statuses = task.links.map(link => statusOf(state, key, link));
    return task.relationship === 'same_action' ? statuses[0] : rollUp(statuses);
  }
  const schedule = scheduleAt(state, id, key);
  if (['reference', 'off'].includes(schedule.mode)) return schedule.mode;
  if (schedule.mode === 'event') {
    const records = id === SHAOCA ? shaocaOccurrences(state, key) : events(state, key, id);
    return records.length ? rollUp(records.map(event => event.status)) : 'empty';
  }
  const result = entry(state, key, id).status;
  return result === 'empty' && PLAN_MODES.includes(schedule.mode) && !isQuota(schedule) && !due(state, id, key)
    ? 'unscheduled' : result;
}

export const elapsedSeconds = (timer, now = Date.now()) => {
  if (!timer) return 0;
  return timer.seconds + (timer.started === null ? 0 : Math.max(0, Math.floor((now - timer.started) / 1000)));
};
export function toggleTimer(state, key, now = Date.now(), today = dateKey()) {
  if (key !== today || scheduleAt(state, 'p14.9', key).mode === 'off') return false;
  if (state.timer && state.timer.day !== key) return false;
  if (!state.timer) state.timer = { day: key, started: now, seconds: 0 };
  else if (state.timer.started === null) state.timer.started = now;
  else state.timer = { day: key, started: null, seconds: elapsedSeconds(state.timer, now) };
  return true;
}
export function finishTimer(state, now = Date.now(), today = dateKey()) {
  if (!state.timer) return false;
  const key = state.timer.day;
  const minutes = Math.floor(elapsedSeconds(state.timer, now) / 60);
  if (!minutes || !changeCount(state, key, 'p14.9', Math.min(1440, entry(state, key, 'p14.9').count + minutes), localTime(), today)) return false;
  state.timer = null;
  return true;
}
