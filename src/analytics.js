import { BY_ID, POINTS, QUESTS, RECORDABLE, SERVICE, SHAOCA } from './rules.js';
import { dateKey, range, shiftDay, weekStart } from './dates.js';
import { dayLog, entry, events, shaocaOccurrences, significant } from './model.js';
import { isDue, isQuota, quotaPeriod, scheduleAt } from './schedule.js';

export function obligations(state, from, to, { today = dateKey(), ids = RECORDABLE.map(task => task.id) } = {}) {
  const end = to < today ? to : today;
  const start = from > state.created ? from : state.created;
  if (end < start) return [];
  const records = [];
  const seenPeriods = new Set();
  for (const key of range(start, end)) {
    for (const id of ids) {
      const schedule = scheduleAt(state, id, key);
      if (isDue(schedule, key)) {
        const record = entry(state, key, id);
        records.push({ id, day: key, key: id + '@' + key, status: record.status, count: record.count, target: schedule.target });
      } else if (isQuota(schedule)) {
        const period = quotaPeriod(state, id, key, schedule);
        const periodKey = id + '@' + period.from;
        if (seenPeriods.has(periodKey)) continue;
        seenPeriods.add(periodKey);
        const last = period.to < today ? period.to : today;
        const attempts = range(period.from, last).map(day => ({ day, ...entry(state, day, id) })).filter(record => record.status !== 'empty');
        const complete = attempts.filter(record => record.status === 'done').slice(0, period.expected);
        const remaining = attempts.filter(record => record.status !== 'done').slice(0, period.expected - complete.length);
        const selected = [...complete, ...remaining];
        for (let index = 0; index < period.expected; index++) {
          const record = selected[index];
          const day = record?.day ?? last;
          if (day < start || day > end) continue;
          records.push({
            id, day, key: periodKey + '/' + index, status: record?.status ?? 'empty', count: record?.count ?? 0,
            target: schedule.target
          });
        }
      }
    }
  }
  return records;
}

const percent = (a, b) => b ? Math.round(100 * a / b) : null;
export function summarize(records) {
  const totals = { done: 0, partial: 0, missed: 0, na: 0, empty: 0, repeats: 0, expectedRepeats: 0 };
  for (const record of records) {
    totals[record.status]++;
    if (record.target > 1 && record.status !== 'na' && BY_ID[record.id].unit !== 'minutes') {
      totals.repeats += record.count;
      totals.expectedRepeats += record.target;
    }
  }
  const plan = records.length;
  const marked = plan - totals.empty;
  const observed = marked - totals.na;
  return { ...totals, plan, marked, observed,
    completeness: percent(marked, plan), compliance: percent(totals.done, observed),
    progress: percent(totals.done, plan - totals.na)
  };
}
export function observations(state, from, to) {
  const totals = {
    reflection: { done: 0, partial: 0, missed: 0, na: 0 }, event: { done: 0, partial: 0, missed: 0, na: 0 },
    shaoca: { done: 0, partial: 0, missed: 0, na: 0, empty: 0 }
  };
  for (const [key, log] of Object.entries(state.logs)) {
    if (key < from || key > to) continue;
    for (const [id, record] of Object.entries(log.entries)) {
      if (record.status !== 'empty' && scheduleAt(state, id, key).mode === 'reflection') totals.reflection[record.status]++;
    }
    for (const [id, list] of Object.entries(log.situations)) {
      if (id !== SHAOCA) for (const event of list) totals.event[event.status]++;
    }
    for (const occasion of shaocaOccurrences(state, key)) {
      totals.shaoca[occasion.status]++;
      if (occasion.status !== 'empty') totals.event[occasion.status]++;
    }
  }
  return totals;
}
export function questProgress(state, week, today = dateKey()) {
  const id = state.settings.quests[week] ?? 'reflection';
  const end = shiftDay(week, 6);
  const closed = Object.entries(state.logs).filter(([key, day]) => key >= week && key <= end && key <= today && day.closed).length;
  const study = id === 'study' ? obligations(state, week, end, { today, ids: ['svadhyaya'] }) : [];
  const progress = id === 'study' ? study.filter(record => record.status === 'done').length :
    id === 'review' ? Number(significant(state.reviews[week] ?? '')) : closed;
  const goal = id === 'study' ? study.length : QUESTS[id].goal;
  const eligible = id !== 'study' || today >= end;
  return { id, closed, progress, goal, complete: eligible && goal > 0 && progress >= goal };
}

function streakStats(state, today) {
  const eligible = Object.entries(state.logs).filter(([day, log]) => day <= today && log.closed).map(([day]) => day).sort();
  let best = 0, current = 0, previous = null;
  const onlyPauses = (from, to) => range(from, to).every(key => state.pauses[key]);
  for (const day of eligible) {
    current = previous && onlyPauses(shiftDay(previous, 1), shiftDay(day, -1)) ? current + 1 : 1;
    best = Math.max(best, current);
    previous = day;
  }
  if (previous && !onlyPauses(shiftDay(previous, 1), shiftDay(today, -1))) current = 0;
  return { current, best, days: eligible.length };
}
export function rewards(state, today = dateKey()) {
  // The ledger is a pure projection of the durable obligations and review keys.
  const ledger = new Map();
  const weeks = new Set();
  const relevant = new Set();
  let reflections = 0, service = 0;
  for (const key of Object.keys(state.logs)) {
    if (key > today) continue;
    const log = dayLog(state, key);
    if (log.closed) {
      ledger.set('day:' + key, POINTS.day);
      weeks.add(weekStart(key));
    }
    if (significant(log.note)) reflections++;
    for (const [id, record] of Object.entries(log.entries)) {
      const schedule = scheduleAt(state, id, key);
      if (schedule.mode === 'reflection' && (significant(record.note) || ['done', 'missed', 'partial'].includes(record.status))) reflections++;
      if (record.status === 'done') {
        if (isDue(schedule, key)) ledger.set('task:' + id + '@' + key, POINTS.task);
        else if (isQuota(schedule)) {
          const period = quotaPeriod(state, id, key, schedule);
          const periodKey = id + '@' + period.from;
          if (!relevant.has(periodKey)) {
            relevant.add(periodKey);
            const first = range(period.from, period.to < today ? period.to : today)
              .filter(day => entry(state, day, id).status === 'done').slice(0, period.expected);
            first.forEach((day, index) => ledger.set('task:' + periodKey + '/' + index, POINTS.task));
          }
        }
      }
    }
    for (const id of SERVICE) service += events(state, key, id).filter(event => event.status === 'done').length;
  }
  for (const [week, note] of Object.entries(state.reviews)) {
    if (week <= weekStart(today) && significant(note)) {
      ledger.set('review:' + week, POINTS.review);
      weeks.add(week);
    }
  }
  Object.keys(state.settings.quests).filter(week => week <= weekStart(today)).forEach(week => weeks.add(week));
  for (const week of weeks) if (questProgress(state, week, today).complete) ledger.set('quest:' + week, POINTS.quest);
  const xp = [...ledger.values()].reduce((sum, value) => sum + value, 0);
  const level = Math.min(POINTS.maxLevel, Math.floor(xp / POINTS.levelSize) + 1);
  const progress = level === POINTS.maxLevel ? POINTS.levelSize : xp % POINTS.levelSize;
  return { xp, level, progress, next: POINTS.levelSize - progress, reflections, service, ledger, ...streakStats(state, today) };
}
