import { BY_ID, MODES, QUESTS, SHAOCA, SHAOCA_EVENTS, TEXT_LIMIT } from './rules.js';
import { isDay, isTime, weekStart } from './dates.js';
import { initialState, significant, STATUSES, VERSION } from './model.js';

const dict = value => Boolean(value) && typeof value === 'object' && !Array.isArray(value) &&
  Object.getPrototypeOf(value) === Object.prototype && !Object.keys(value).some(key => ['__proto__', 'constructor', 'prototype'].includes(key));
const integer = (value, min, max) => Number.isInteger(value) && value >= min && value <= max;
const note = value => typeof value === 'string' && value.length <= TEXT_LIMIT;
const time = value => dict(value) && isTime(value.time) && note(value.zone) && note(value.recordedAt) &&
  (value.shaoca === undefined || STATUSES.includes(value.shaoca)) &&
  Number.isFinite(Date.parse(value.recordedAt));
const idList = list => Array.isArray(list) && list.every(id => typeof id === 'string' && BY_ID[id]) && new Set(list).size === list.length;
const fit = (value, validator) => dict(value) && Object.entries(value).every(([key, data]) => validator(key, data));
const entryValid = record => dict(record) && STATUSES.includes(record.status) &&
  integer(record.count, 0, 1440) && note(record.note) && Array.isArray(record.times) && record.times.length <= 1440 &&
  record.times.every(time) && (record.target === undefined || integer(record.target, 1, 1440));
const eventValid = event => time(event) && typeof event.id === 'string' && event.id.length > 0 && event.id.length < 100 &&
  STATUSES.includes(event.status) && note(event.note);
const scheduleValid = version => dict(version) && isDay(version.from) &&
  Object.hasOwn(MODES, version.mode) && !['linked', 'reference'].includes(version.mode) &&
  Array.isArray(version.days) && version.days.length > 0 && version.days.every(day => integer(day, 0, 6)) &&
  integer(version.every, 1, 365) && integer(version.monthday, 1, 31) && integer(version.quota, 1, 31) &&
  integer(version.target, 1, 1440) && Array.isArray(version.slots) && version.slots.length <= 24 && version.slots.every(isTime);
const week = key => isDay(key) && weekStart(key) === key;

export function validate(state) {
  if (!dict(state) || state.version !== VERSION || !isDay(state.created) || !dict(state.settings)) return false;
  const { settings, timer } = state;
  return fit(state.logs, (day, log) => isDay(day) && day >= state.created && dict(log) && note(log.note) &&
      typeof log.closed === 'boolean' && (log.zone === undefined || note(log.zone)) &&
      fit(log.entries, (id, value) => Boolean(BY_ID[id]) && BY_ID[id].mode !== 'reference' &&
        (BY_ID[id].mode !== 'linked' || id === 'w.36') && entryValid(value)) &&
      fit(log.situations, (id, values) => Boolean(BY_ID[id]) && !['reference', 'linked'].includes(BY_ID[id].mode) &&
        Array.isArray(values) && values.every(eventValid) && new Set(values.map(value => value.id)).size === values.length &&
        (id === SHAOCA ? values.every(value => value.occasion === undefined || Object.hasOwn(SHAOCA_EVENTS, value.occasion)) :
          values.every(value => value.status !== 'empty') && (values.length <= 1 || values.every(value => value.status !== 'na'))))) &&
    fit(state.reviews, (key, value) => week(key) && note(value)) &&
    fit(state.spiritualDates, (key, value) => isDay(key) && note(value)) &&
    fit(state.pauses, (key, value) => isDay(key) && value === true) &&
    idList(settings.core) && idList(settings.quick) && typeof settings.animate === 'boolean' && typeof settings.rewards === 'boolean' &&
    (settings.displayName === undefined || typeof settings.displayName === 'string' && settings.displayName.length <= 40) &&
    fit(settings.quests, (key, value) => week(key) && Object.hasOwn(QUESTS, value)) &&
    fit(settings.schedules, (id, versions) => Boolean(BY_ID[id]) && !['linked', 'reference'].includes(BY_ID[id].mode) &&
      Array.isArray(versions) && versions.every((version, index) => scheduleValid(version) &&
        (index === 0 || version.from > versions[index - 1].from))) &&
    dict(settings.reminders) && typeof settings.reminders.enabled === 'boolean' &&
    ['morning', 'evening', 'quietStart', 'quietEnd'].every(key => isTime(settings.reminders[key])) &&
    (timer === null || (dict(timer) && isDay(timer.day) &&
      integer(timer.seconds, 0, Number.MAX_SAFE_INTEGER) &&
      (timer.started === null || integer(timer.started, 0, Number.MAX_SAFE_INTEGER))));
}

function migrate(old) {
  if (!isDay(old.created) || !dict(old.logs) || !dict(old.settings) || !dict(old.settings.schedules)) throw Error('Неверная структура версии 1');
  const next = initialState(old.created);
  for (const [id, rules] of Object.entries(old.settings.schedules)) {
    if (!BY_ID[id] || ['reference', 'linked'].includes(BY_ID[id].mode)) continue;
    const versions = Array.isArray(rules) ? rules : [{ ...rules, from: old.created }];
    next.settings.schedules[id] = versions.map(rule => ({
      from: rule.from, mode: rule.mode, days: [((Number(rule.weekday ?? 6) + 6) % 7)],
      every: 2, monthday: Number(rule.monthday ?? 1), quota: 2, target: Number(rule.target ?? BY_ID[id].target ?? 1), slots: []
    })).sort((a, b) => a.from.localeCompare(b.from));
  }
  for (const [key, log] of Object.entries(old.logs)) {
    if (!dict(log) || !dict(log.entries)) throw Error('Неверная запись дня');
    const changed = { entries: {}, situations: {}, note: log.note ?? '', closed: log.closed === true };
    for (const [id, record] of Object.entries(log.entries)) {
      if (!BY_ID[id] || !dict(record) || !STATUSES.includes(record.status)) throw Error('Неверная отметка');
      if (BY_ID[id].mode === 'reference' || (BY_ID[id].mode === 'linked' && id !== 'w.36')) continue;
      const pastSchedule = next.settings.schedules[id]?.findLast(rule => rule.from <= key);
      if ((pastSchedule?.mode ?? BY_ID[id].mode) === 'event' && record.status !== 'empty') {
        changed.situations[id] = [{
          id: 'legacy-' + id, status: record.status, note: record.note ?? '', time: '00:00',
          zone: 'Неизвестно', recordedAt: key + 'T12:00:00Z', legacyTime: true
        }];
      } else {
        changed.entries[id] = { status: record.status, count: record.count ?? 0, note: record.note ?? '', times: [] };
      }
    }
    if (changed.closed && !significant(changed.note) && !Object.values(changed.entries).some(record => record.status !== 'empty') &&
        !Object.keys(changed.situations).length) changed.closed = false;
    next.logs[key] = changed;
    if (key < next.created) next.created = key;
  }
  if (dict(old.spiritualDates)) next.spiritualDates = old.spiritualDates;
  for (const key of ['morning', 'evening']) {
    if (isTime(old.settings.reminders?.[key])) next.settings.reminders[key] = old.settings.reminders[key];
  }
  next.settings.reminders.enabled = old.settings.reminders?.enabled === true;
  return next;
}
export function readBackup(source) {
  if (source.length > 4_000_000) throw Error('Файл превышает 4 МБ');
  const parsed = JSON.parse(source);
  const state = parsed?.version === 1 ? migrate(parsed) : parsed;
  if (!validate(state)) throw Error('Формат резервной копии не поддерживается или повреждён');
  return state;
}
