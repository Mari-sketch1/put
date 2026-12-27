import { BY_ID, EVENT_RULES, PLAN_MODES, RECORDABLE, RULE_REVISION_DAY } from './rules.js';
import { dateKey, dayDistance, monthEnd, monthStart, shiftDay, weekday, weekStart } from './dates.js';

export const isQuota = schedule => ['quotaWeek', 'quotaMonth'].includes(schedule.mode);
export function scheduleAt(state, id, key) {
  const task = BY_ID[id];
  const base = {
    from: state.created, mode: task.mode, days: [id === 'p16.15' ? 6 : 5],
    every: 2, monthday: 1, quota: 2, target: task.target ?? 1, slots: []
  };
  const change = state.settings.schedules[id]?.findLast(version => version.from <= key);
  if (key >= RULE_REVISION_DAY) {
    if (task.retired) return { ...base, from: RULE_REVISION_DAY, mode: 'off' };
    if (EVENT_RULES.has(id) && change?.mode !== 'off') {
      return { ...base, from: RULE_REVISION_DAY, mode: 'event' };
    }
  }
  return change ? { ...base, ...change } : base;
}
export function changeSchedule(state, id, patch, from = dateKey()) {
  const previous = state.settings.schedules[id] ?? [];
  const version = { ...scheduleAt(state, id, from), ...patch, from };
  if (from >= RULE_REVISION_DAY && EVENT_RULES.has(id) && patch.mode !== 'off') version.mode = 'event';
  state.settings.schedules[id] = [...previous.filter(change => change.from !== from), version]
    .sort((a, b) => a.from.localeCompare(b.from));
}
export function quotaPeriod(state, id, key, schedule = scheduleAt(state, id, key)) {
  const weekly = schedule.mode === 'quotaWeek';
  const base = weekly ? weekStart(key) : monthStart(key);
  const ceiling = weekly ? shiftDay(base, 6) : monthEnd(key);
  const nextVersion = state.settings.schedules[id]?.find(version => version.from > key)?.from;
  const from = base < schedule.from ? schedule.from : base;
  const to = nextVersion && nextVersion <= ceiling ? shiftDay(nextVersion, -1) : ceiling;
  return { from, to, expected: Math.min(schedule.quota, dayDistance(from, to) + 1) };
}
export function isDue(schedule, key) {
  switch (schedule.mode) {
    case 'daily': return true;
    case 'weekly': return schedule.days.includes(weekday(key));
    case 'interval': return dayDistance(schedule.from, key) % schedule.every === 0;
    case 'monthly': return Number(key.slice(8)) === Math.min(schedule.monthday, Number(monthEnd(key).slice(8)));
    default: return false;
  }
}
export const due = (state, id, key) => isDue(scheduleAt(state, id, key), key);
export const plannedToday = (state, key) => RECORDABLE.filter(task => PLAN_MODES.includes(scheduleAt(state, task.id, key).mode))
  .filter(task => due(state, task.id, key) || isQuota(scheduleAt(state, task.id, key)));
