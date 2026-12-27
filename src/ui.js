import { BY_ID, DIRECTIONS, GROUPS, LABELS, MODES, QUESTS, RECORDABLE, REVIEW_LABELS, RULES, SHAOCA, canonicalLeaves } from './rules.js';
import { WEEKDAYS, formatDate, formatDay, formatMonth, formatShort, monthStart, range, shiftDay, weekStart } from './dates.js';
import { dayLog, elapsedSeconds, entry, hasLog, shaocaOccurrences, statusOf } from './model.js';
import { due, isQuota, plannedToday, quotaPeriod, scheduleAt } from './schedule.js';
import { obligations, observations, questProgress, summarize } from './analytics.js';

const paths = {
  lotus: '<path d="M12 5c3 2 4.5 5.2 4 8.6A7.4 7.4 0 0 1 12 19a7.4 7.4 0 0 1-4-5.4C7.5 10.2 9 7 12 5Z"/><path d="M8 12c-2-2-4.1-2.7-6-2.4C2.4 15.4 6 19 12 19c6 0 9.6-3.6 10-9.4-1.9-.3-4 .4-6 2.4M5 10.3C4.4 8.5 4.4 7.1 4.7 6c2.2.3 3.8 1.4 5 3.1m9.3 1.2c.6-1.8.6-3.2.3-4.3-2.2.3-3.8 1.4-5 3.1"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18m-13 5h.01m4 0h.01m4 0h.01m-8 3h.01m4 0h.01"/>',
  chart: '<path d="M3 3v18h18M8 16v-3m5 3V9m5 7V5"/>',
  bars: '<path d="M5 19v-5m7 5V9m7 10V4" stroke-width="2.8"/>',
  sunrise: '<path d="M2 19h20M4 16h16M7 16a5 5 0 0 1 10 0M12 5V2m-6 7L3.5 6.5m14.5 2L20.5 6.5M4 13H2m20 0h-2"/>',
  bell: '<path d="M6 9a6 6 0 0 1 12 0c0 6 2 7 3 8H3c1-1 3-2 3-8Zm4 11h4m-2-18v1"/>',
  user: '<circle cx="12" cy="8" r="3.3"/><path d="M5 21v-2a7 7 0 0 1 14 0v2"/>',
  drop: '<path d="M12 2c1 4.5 6.5 8.3 6.5 13.1A6.5 6.5 0 0 1 5.5 15C5.5 10.3 11 6.5 12 2Zm-3.5 14.5a3.5 3.5 0 0 0 3.5 2.4"/>',
  hourglass: '<path d="M5 3h14M5 21h14M7 3v2c0 3.4 3.2 5.2 5 7-1.8 1.8-5 3.6-5 7v2M17 3v2c0 3.4-3.2 5.2-5 7 1.8 1.8 5 3.6 5 7v2"/>',
  book: '<path d="M12 6C8.5 3.8 5.4 3.8 2.5 5v14c3-1.2 6.2-1.2 9.5 1 3.3-2.2 6.5-2.2 9.5-1V5c-2.9-1.2-6-1.2-9.5 1Zm0 0v14"/>',
  flame: '<path d="M12.5 2c1 5 6.5 7.5 6.5 13a7 7 0 0 1-14 0c0-2.9 1.4-5.2 3.8-7 .1 2.2 1.4 3 2.1 3.5.7-2 2-4.3 1.6-9.5Z"/><path d="M12 19c-2 0-3.1-1.6-2.5-3.2.3-.9 1.3-1.7 2.3-2.8 1 1 2.6 2 2.6 3.6 0 1.3-.9 2.4-2.4 2.4Z"/>',
  star: '<path d="M12 2c1.6 6 3.5 8 10 10-6.5 2-8.4 4-10 10-1.6-6-3.5-8-10-10 6.5-2 8.4-4 10-10Z"/>',
  moon: '<path d="M20.7 15.7A9 9 0 1 1 9 3.3a8 8 0 0 0 11.7 12.4ZM17 3v5m-2.5-2.5h5m2 3.5v3m-1.5-1.5h3"/>',
  settings: '<path d="M4 7h16M4 17h16"/><circle cx="9" cy="7" r="2.5" fill="var(--paper)"/><circle cx="15" cy="17" r="2.5" fill="var(--paper)"/>',
  chevron: '<path d="m9 5 7 7-7 7"/>', left: '<path d="m15 5-7 7 7 7"/>',
  plus: '<path d="M12 5v14M5 12h14"/>', minus: '<path d="M5 12h14"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>', check: '<path d="m5 12 4 4L19 6"/>',
  circle: '<circle cx="12" cy="12" r="8"/>', clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  wind: '<path d="M3 8h13a3 3 0 1 0-3-3M3 12h16a2 2 0 1 1-2 2M3 16h9a3 3 0 1 1-3 3"/>',
  hands: '<path d="M12 18v-14c-2-1-3 1-3 4v5l-5 5m8 0 4 3m-4-3-4 3m4-17c2-1 3 1 3 4v5l5 5"/>',
  yoga: '<circle cx="12" cy="4.5" r="2.3"/><path d="M12 9c-2 0-3.2 1.3-4.2 4L4 16m8-7c2 0 3.2 1.3 4.2 4l3.8 3m-10 0c-3 0-6 1-6 3s4 2 8 0c4 2 8 2 8 0s-3-3-6-3"/>',
  note: '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M9 8h6m-6 4h6m-6 4h4"/>',
  music: '<path d="M9 18V5l11-2v13M9 7l11-2"/><ellipse cx="6" cy="18" rx="3" ry="2"/><ellipse cx="17" cy="16" rx="3" ry="2"/>',
  list: '<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 3h6v4H9zm0 9h6m-6 4h6"/>',
  leaf: '<path d="M6 17c0-8 5-11 13-12 0 8-3 14-10 14-2 0-3-1-3-2Zm-3 4 10-10"/>',
  search: '<circle cx="10.5" cy="10.5" r="6"/><path d="m15 15 4 4"/>',
  pause: '<path d="M9 5v14m6-14v14"/>', play: '<path d="m8 5 12 7-12 7Z"/>',
  cloud: '<path d="M7 18h11a4 4 0 0 0 .4-8 6 6 0 0 0-11.6 1A3.5 3.5 0 0 0 7 18Z"/>'
};
export const icon = (name, classes = '') => `<svg class="icon ${classes}" viewBox="0 0 24 24" fill="none" stroke="currentColor"
  stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name] ?? paths.leaf}</svg>`;
export const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
})[char]);
const taskIcons = { 'p16.14': 'lotus', sadhana: 'hands', asanas: 'yoga', 'p14.9': 'hourglass', [SHAOCA]: 'drop',
  svadhyaya: 'book', kirtan: 'music', kaoshiki: 'yoga', duties: 'list' };
const tabs = [['today', 'sunrise', 'Сегодня'], ['calendar', 'calendar', 'Календарь'], ['analytics', 'bars', 'Аналитика'], ['rules', 'note', 'Правила']];
export const nav = active => `<nav class="bottom-nav" aria-label="Разделы">${tabs.map(([id, symbol, label]) =>
  `<button data-action="tab" data-tab="${id}" ${(active === id || (id === 'today' && active === 'review')) ? 'aria-current="page"' : ''}>
  ${icon(symbol)}<span>${label}</span></button>`).join('')}</nav>`;
export const iconButton = (symbol, label, action, attrs = '') =>
  `<button class="icon-button" aria-label="${esc(label)}" data-action="${action}" ${attrs}>${icon(symbol)}</button>`;
export const button = (text, action, attributes = '', kind = 'secondary') =>
  `<button class="button ${kind}" data-action="${action}" ${attributes}>${text}</button>`;
export const attrsId = id => `data-id="${esc(id)}"`;
export const offIf = disabled => disabled ? 'disabled' : '';
export const pct = value => value === null ? '—' : `${value}%`;
export const bar = (value, max, label) => {
  const ratio = max > 0 ? Math.max(0, Math.min(100, 100 * value / max)) : 0;
  return `<div class="progress" role="progressbar" aria-label="${esc(label)}" aria-valuenow="${Math.round(ratio)}"><span style="width:${ratio}%"></span></div>`;
};
export const medallion = (content, extra = '') => `<span class="medallion ${extra}" aria-hidden="true"><span>${content}</span></span>`;
const statusWord = (status, review = false) => (review ? REVIEW_LABELS[status] : LABELS[status]) ?? LABELS[status];
export const status = (value, review) => `<span class="status ${value}">${statusWord(value, review)}</span>`;
export const dayWord = count => (count % 100 >= 11 && count % 100 <= 14) ? 'дней' :
  count % 10 === 1 ? 'день' : [2, 3, 4].includes(count % 10) ? 'дня' : 'дней';
export const digits = seconds => `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
const options = (values, selected, title) =>
  (title ? '<option value="all">' + esc(title) + '</option>' : '') + Object.entries(values).map(([id, label]) =>
    `<option value="${esc(id)}" ${id === selected ? 'selected' : ''}>${esc(label)}</option>`).join('');
export { options };

function dateControl(context) {
  const { selected, today } = context;
  return `<div class="day-control">
    <h1 aria-label="${selected === today ? 'Сегодня' : 'Дневник дня'}"><time datetime="${selected}">${formatDate(selected)}</time></h1>
    ${selected === today ? '<span class="today-tag">Сегодня</span>' : button('К сегодня', 'today', '', 'today-tag')}
    <div class="date-arrows">${iconButton('left', 'Предыдущий день', 'move-day', 'data-delta="-1"')}
    ${iconButton('chevron', 'Следующий день', 'move-day', 'data-delta="1"')}</div></div>`;
}
const basicHeader = (title, subtitle = '') => `<header class="page-header"><div><h1>${title}</h1>
  ${subtitle ? `<p class="muted">${subtitle}</p>` : ''}</div>${iconButton('settings', 'Настройки', 'settings')}</header>`;

export function taskRow(context, task, compact = false) {
  const { state, selected, today } = context;
  const { mode, target } = scheduleAt(state, task.id, selected);
  const mark = statusOf(state, selected, task.id);
  const logged = entry(state, selected, task.id);
  const timer = task.unit === 'minutes';
  const quantitative = target > 1 && !timer;
  const activeTimer = state.timer?.day === selected ? state.timer : null;
  const sub = task.unit === 'minutes' ? `${logged.count} из ${target} мин` :
    quantitative ? `${logged.count} из ${target}` : task.id === 'p16.15' ? 'Еженедельная практика' : '';
  const writable = selected <= today && !['linked', 'reference', 'off', 'reflection', 'event'].includes(mode);
  const rowId = attrsId(task.id);
  const title = esc(task.label);
  return `<div class="task-row ${compact ? 'compact' : ''}">
    <button class="task-name" data-action="detail" ${rowId}>
      <span class="tile-icon">${icon(taskIcons[task.id])}</span>
      <span><strong>${title}</strong>${sub ? `<small>${sub}</small>` : ''}</span>
    </button>
    ${writable && quantitative ? `<div class="counter">${iconButton('minus', `Убавить: ${task.label}`, 'count', `${rowId} data-delta="-1" ${offIf(logged.count === 0)}`)}
      <b class="counter-display">${logged.count}/${target}</b>
      ${iconButton('plus', `Добавить: ${task.label}`, 'count', `${rowId} data-delta="1" ${offIf(logged.count >= 1440)}`)}</div>` :
    writable && timer ? `<div class="timer-control">
      ${iconButton(activeTimer?.started != null ? 'pause' : 'play',
        activeTimer?.started != null ? 'Приостановить маунаврату' : 'Запустить маунаврату',
        'timer-toggle', offIf(selected !== today || (state.timer && !activeTimer)))}
      <button class="timer-open" data-action="detail" ${rowId} aria-label="Таймер маунавраты">
      ${activeTimer ? '<span data-timer>' + digits(elapsedSeconds(activeTimer)) + '</span>' :
        mark === 'done' ? icon('check') : `<span>${digits(logged.count * 60)}</span>`}</button></div>` :
    writable ? `<button class="check-button ${mark}" aria-label="${title}: ${statusWord(mark)}" aria-pressed="${mark === 'done'}"
      data-action="toggle" ${rowId}>${icon(mark === 'done' ? 'check' : mark === 'partial' ? 'minus' : mark === 'missed' ? 'close' : 'circle')}</button>` :
    status(mark, mode === 'reflection' || mode === 'event')}
  </div>`;
}
function quotaRow(context, task) {
  const { state, selected, today } = context;
  const { from, to, expected } = quotaPeriod(state, task.id, selected);
  const count = range(from, to < today ? to : today).filter(key => entry(state, key, task.id).status === 'done').length;
  return `<div class="quota-row">${taskRow(context, task, true)}<small>За период ${formatShort(from)} — ${formatShort(to)} · ${count}/${expected}</small></div>`;
}
function practiceRing(percent) {
  return `<div class="practice-ring" role="progressbar" aria-label="Основные практики" aria-valuenow="${percent ?? 0}">
    <svg viewBox="0 0 260 264" aria-hidden="true">
      <defs><linearGradient id="dailyArc" x1="0%" y1="0%" x2="95%" y2="100%"><stop stop-color="#f8b765"/><stop offset="1" stop-color="#cc5e35"/></linearGradient></defs>
      <path d="M111 9a124 124 0 0 0 1 247" fill="none" stroke="#a09860" stroke-width=".75"/>
      <g fill="#898556"><circle cx="111" cy="9" r="3.8"/><circle cx="18" cy="73" r="4.3"/><circle cx="46" cy="229" r="4"/></g>
      <circle cx="132" cy="132" r="100" fill="none" stroke="#ecddcc" stroke-width="14"/>
      ${percent ? `<circle class="ring-amount" cx="132" cy="132" r="100" fill="none" pathLength="100"
        transform="rotate(-90 132 132)" stroke="url(#dailyArc)" stroke-width="16" stroke-linecap="round"
        stroke-dasharray="${Math.min(percent, 99.94)} 100"/>` : ''}
    </svg>
    <img alt="" src="./assets/progress-lotus.svg">
  </div>`;
}
export function todayPage(context) {
  const { state, selected, today, reward, expanded, profile, pagesOnly } = context;
  const future = selected > today;
  const planned = plannedToday(state, selected).filter(task => !task.retired);
  const core = state.settings.core.map(id => planned.find(task => task.id === id)).filter(Boolean);
  const other = planned.filter(task => !core.includes(task));
  const progress = core.filter(task => statusOf(state, selected, task.id) !== 'na');
  const done = progress.filter(task => statusOf(state, selected, task.id) === 'done').length;
  const quest = questProgress(state, weekStart(selected), today);
  const closed = dayLog(state, selected).closed;
  const percent = progress.length ? Math.round(100 * done / progress.length) : null;
  const name = profile?.name || state.settings.displayName;
  const shaoca = shaocaOccurrences(state, selected);
  const grouped = Object.entries(DIRECTIONS).map(([id, title]) => {
    const group = other.filter(task => task.direction === id);
    return group.length ? `<section class="task-group"><h3>${title}</h3>${group.map(task => isQuota(scheduleAt(state, task.id, selected)) ?
      quotaRow(context, task) : taskRow(context, task, true)).join('')}</section>` : '';
  }).join('');
  return `<header class="today-header">
    <button class="brand" data-action="today" aria-label="Путь · к текущей дате">${icon('lotus')} <span>Путь</span></button>
    <div class="header-tools">
      <button class="profile-button" data-action="${pagesOnly ? 'local-profile' : 'settings'}" aria-label="Профиль">
        ${icon('user')}${name ? `<span>${esc(name)}</span>` : ''}</button>
      ${iconButton('calendar', 'Открыть календарь', 'tab', 'data-tab="calendar"')}
      ${iconButton('bell', 'Настройки', 'settings', state.settings.reminders.enabled ? 'data-reminders="on"' : '')}
    </div>
  </header>${dateControl(context)}
  <div class="today-grid">
    <section class="practice-overview" aria-label="Прогресс практик">
      ${practiceRing(percent)}
      <div class="progress-readout">
        <div class="progress-numbers"><strong>${progress.length ? `${done} из ${progress.length}` : '—'}</strong>
          <span>${pct(percent)}</span></div>
        ${state.settings.rewards ? `<div class="today-rewards">
          <button class="level-line" data-action="rewards">${icon('bars')}<span>Уровень ${reward.level}
            ${bar(reward.progress, 100, 'Опыт уровня')}</span></button>
          <button data-action="rewards">${icon('star')} <span>${reward.xp} XP</span></button>
          <button data-action="rewards">${icon('flame')} <span>Серия: ${reward.current} ${dayWord(reward.current)}</span></button>
        </div>` : ''}
      </div>
    </section>
    <section class="stack practice-section" aria-label="Практики">
      <div class="practice-list">${core.map(task => isQuota(scheduleAt(state, task.id, selected)) ? quotaRow(context, task) : taskRow(context, task)).join('') ||
        '<div class="empty">Основные практики можно выбрать в настройках.</div>'}</div>
      ${other.length ? `<details class="panel details-card" ${expanded ? 'open' : ''} data-remember="other">
        <summary>${icon('list')}<strong>Другие действия</strong><span class="tally">${other.length}</span></summary><div class="details-content">${grouped}</div>
      </details>` : ''}
    </section>
    <aside class="stack today-aside" aria-label="Самоанализ и награды">
      ${scheduleAt(state, SHAOCA, selected).mode === 'event' ? `<button class="panel situation-card shaoca-card" data-action="detail" ${attrsId(SHAOCA)}>
        ${icon('drop')}<span><strong>Вьяпака шауча</strong><small>${shaoca.length ? `Отмечено ${shaoca.filter(item => item.status !== 'empty').length} из ${shaoca.length} случаев` : 'Перед практикой, едой и сном'}</small></span>${icon('chevron')}
      </button>` : ''}
      <button class="panel journal-card" data-action="tab" data-tab="review">
        <span class="tile-icon">${icon('moon')}</span>
        <span><strong>Вечерний самоанализ</strong><small>${closed ? 'День завершён' : future ? 'Откроется в эту дату' : hasLog(state, selected) && dayLog(state, selected).note ? 'Дневник начат' : 'Подвести итоги дня'}</small></span>${icon('chevron')}
      </button>
      <button class="panel situation-card" data-action="situation" ${offIf(future)}>
        ${icon('plus')}<span>Записать ситуацию</span>${icon('chevron')}
      </button>
      ${state.settings.rewards ? `<button class="panel quest-card" data-action="rewards">
        <span class="quest-content"><strong>Задание недели</strong><small>${esc(QUESTS[quest.id].name)}</small>${bar(quest.progress, quest.goal, 'Задание недели')}
        <span class="split"><span>${quest.progress}/${quest.goal || '—'}</span><b>+30 XP</b></span></span>
        ${medallion(icon('lotus'), 'quest-medal')}
      </button>` : ''}
    </aside>
  </div>`;
}

const reflectionQuestions = {
  'yn.1': 'Удалось ли мне бережно отнестись к другим?',
  'yn.2': 'Использовала ли я слова и мысли во благо?',
  'sh.5': 'Удалось ли мне сохранить самообладание?',
  'sh.6': 'Как я проявила доброжелательность?',
  'sh.15': 'Как я отнеслась к своим обязанностям?',
  'yn.7': 'Что помогло мне ценить то, что есть?',
  'p16.10': 'Что помогло мне сохранять твердость в Иште?'
};
function quickReviewRow(context, task) {
  const { state, selected, today } = context;
  if (scheduleAt(state, task.id, selected).mode !== 'reflection') return taskRow(context, task);
  const mark = statusOf(state, selected, task.id);
  const question = reflectionQuestions[task.id] ?? task.label;
  return `<article class="panel quick-review">
    <button class="quick-question" data-action="detail" ${attrsId(task.id)}>
      <strong>${esc(question)}</strong><small>${esc(task.label)}</small></button>
    <div class="status-options quick-statuses" role="group" aria-label="${esc(task.label)}">
      ${['done', 'partial', 'missed', 'na'].map(value => button(REVIEW_LABELS[value], 'quick-status',
        `${attrsId(task.id)} data-status="${value}" aria-pressed="${mark === value}" ${offIf(selected > today)}`)).join('')}
    </div>
  </article>`;
}
export function reviewRows(context) {
  const { state, selected, reviewAll, reviewQuery, reviewEmpty } = context;
  const available = RECORDABLE.filter(task => ['reflection', 'event'].includes(scheduleAt(state, task.id, selected).mode));
  const pool = (reviewAll ? available : state.settings.quick.map(id => available.find(task => task.id === id)).filter(Boolean))
    .filter(task => matches(task, reviewQuery) && (!reviewEmpty || statusOf(state, selected, task.id) === 'empty'));
  if (!pool.length) return '<p class="panel empty">Подходящих вопросов нет.</p>';
  if (!reviewAll) return pool.map(task => quickReviewRow(context, task)).join('');
  return Object.entries(DIRECTIONS).map(([id, title]) => {
    const tasks = pool.filter(task => task.direction === id);
    return tasks.length ? `<details class="panel details-card" ${reviewQuery || reviewEmpty ? 'open' : ''}>
      <summary><strong>${title}</strong><span class="tally">${tasks.length}</span></summary>
      <div class="details-content">${tasks.map(task => taskRow(context, task, true)).join('')}</div></details>` : '';
  }).join('');
}
export function reviewPage(context) {
  const { state, selected, today, reviewAll, reviewQuery, reviewEmpty } = context;
  const log = dayLog(state, selected);
  const future = selected > today;
  return `${basicHeader('Самоанализ', formatDay(selected))}
    <div class="two-col">
      <section class="panel journal-editor stack">
        <div class="split"><h2>Дневник</h2>${log.closed ? status('done').replace('Выполнено', 'День завершён') : ''}</div>
        <label for="journal">Что получилось? Что я поняла? Что хочу изменить?</label>
        <textarea id="journal" maxlength="20000" rows="8" ${offIf(future)}>${esc(log.note)}</textarea>
        <div class="split wrap"><small data-save-status>${future ? 'Предстоящий день' : 'Автосохранение'}</small>
          ${button(log.closed ? 'Открыть для правок' : 'Завершить день', 'close-day', offIf(future), 'primary')}</div>
        ${button(state.pauses[selected] ? 'Снять паузу' : 'Пауза серии на этот день', 'pause-day', '', 'text-button')}
      </section>
      <section class="stack">
        <div class="section-title"><h2>Вопросы дня</h2></div>
        <div class="segmented">${button('Быстрый режим', 'review-mode', `data-mode="quick" aria-pressed="${!reviewAll}"`)}
          ${button('Все правила', 'review-mode', `data-mode="all" aria-pressed="${reviewAll}"`)}</div>
        ${reviewAll ? `<input type="search" id="reviewQuery" aria-label="Поиск вопросов" placeholder="Поиск вопросов" value="${esc(reviewQuery)}">
          <label class="inline-field"><input type="checkbox" id="reviewEmpty" ${reviewEmpty ? 'checked' : ''}> Только неотмеченные</label>` : ''}
        <div id="reviewRows" class="stack tight">${reviewRows(context)}</div>
      </section>
    </div>`;
}

export function calendarPage(context) {
  const { state, selected, today, month } = context;
  const first = monthStart(month);
  const start = weekStart(first);
  const days = range(start, shiftDay(start, 41));
  const actual = plannedToday(state, selected).filter(task => due(state, task.id, selected));
  const log = dayLog(state, selected);
  return `${basicHeader('Календарь', 'История и план по дням')}
    <div class="two-col">
      <section class="panel calendar-panel">
        <div class="split"><h2 class="capitalize">${formatMonth(first)}</h2><div class="inline">
          ${iconButton('left', 'Предыдущий месяц', 'month', 'data-delta="-1"')}${iconButton('chevron', 'Следующий месяц', 'month', 'data-delta="1"')}
        </div></div>
        <div class="calendar-grid">${WEEKDAYS.map(day => `<small>${day}</small>`).join('')}
          ${days.map(key => {
            const logStatus = dayLog(state, key).closed ? 'closed' : hasLog(state, key) ? 'logged' : key > today ? 'future' : 'empty';
            const name = state.spiritualDates[key];
            return `<button data-action="pick-day" data-day="${key}" aria-label="${formatDay(key)} · ${{ closed: 'завершён', logged: 'есть записи', future: 'предстоит', empty: 'нет данных' }[logStatus]}${name ? ' · ' + esc(name) : ''}"
              class="calendar-day ${logStatus} ${key.slice(0, 7) === month.slice(0, 7) ? '' : 'outside'}" aria-pressed="${selected === key}" ${today === key ? 'aria-current="date"' : ''}>
              ${Number(key.slice(8))}${name ? icon('star', 'spiritual-star') : ''}<i></i></button>`;
          }).join('')}
        </div>
        <div class="legend"><span><i class="green-dot"></i> Завершён</span><span><i class="gold-dot"></i> Есть записи</span><span>${icon('star')} Духовная дата</span><span>Светлые цифры · предстоящие</span></div>
      </section>
      <section class="panel stack">
        <div class="split wrap"><h2>${formatDay(selected)}</h2>${log.closed ? status('done').replace('Выполнено', 'День завершён') : ''}</div>
        <p class="muted">${selected > today ? 'Предстоящий день' : hasLog(state, selected) ? 'Есть записи в дневнике' : 'Записей пока нет'}</p>
        ${state.spiritualDates[selected] ? `<p class="spiritual-label">${icon('star')} ${esc(state.spiritualDates[selected])}</p>` : ''}
        <div class="inline wrap">${button('Открыть день', 'tab', 'data-tab="today"', 'primary')}${button('Духовная дата', 'spiritual')}</div>
        <h3>Плановые действия</h3>
        ${actual.filter(task => scheduleAt(state, task.id, selected).mode !== 'daily').map(task => taskRow(context, task, true)).join('') ||
          '<p class="muted">На этот день нет действий с отдельным графиком.</p>'}
      </section>
    </div>`;
}

function metrics(values) {
  return `<div class="metric-grid">${[
    ['Выполнено', values.done], ['Частично', values.partial], ['Не выполнено', values.missed],
    ['Не применимо', values.na], ['Не отмечено', values.empty], ['В плане', values.plan]
  ].map(([label, value]) => `<div><strong>${value}</strong><small>${label}</small></div>`).join('')}</div>`;
}
export function analyticsPage(context) {
  const { state, today, filters, reward } = context;
  const { from, to } = filters;
  const all = obligations(state, from, to, { today });
  const result = summarize(all);
  const observed = observations(state, from, to);
  const span = range(from, to < today ? to : today);
  const byWeek = span.length > 35;
  const buckets = [...new Set(span.map(key => byWeek ? weekStart(key) : key))];
  const bucketResult = new Map(buckets.map(key => [key, []]));
  all.forEach(record => bucketResult.get(byWeek ? weekStart(record.day) : record.day)?.push(record));
  const groups = filters.source ? GROUPS : DIRECTIONS;
  return `${basicHeader('Аналитика', 'Практики, наблюдения и регулярность')}
    <div class="panel filters-panel">
      <div class="segmented range-buttons">${Object.entries({ week: 'Неделя', month: 'Месяц', quarter: 'Квартал', year: 'Год', custom: 'Период' }).map(([id, title]) =>
        button(title, 'period', `data-period="${id}" aria-pressed="${filters.period === id}"`)).join('')}</div>
      <div class="date-fields"><label>С <input type="date" id="from" value="${from}" max="${today}"></label>
        <label>По <input type="date" id="to" value="${to}" max="${today}"></label></div>
    </div>
    <div class="two-col">
      <div class="stack">
        <section class="panel stack"><h2>Плановые действия</h2>
          ${!result.marked ? '<p class="muted">За выбранный период пока нет отметок.</p>' : ''}
          <div class="score-grid">
            <div><small>Полнота данных</small><strong>${pct(result.completeness)}</strong><small>${result.marked} из ${result.plan} отмечено</small></div>
            <div><small>Соблюдение</small><strong>${pct(result.compliance)}</strong><small>${result.done} из ${result.observed} с оценкой</small></div>
          </div>${metrics(result)}
          ${result.expectedRepeats ? `<p class="muted">Повторения в счётчиках: ${result.repeats} из ${result.expectedRepeats}</p>` : ''}
        </section>
        <section class="panel stack"><h2>Динамика</h2>
          <p class="muted">Доля выполненных действий в плане ${byWeek ? 'по неделям' : 'по дням'}. Штриховка — дни без отметок.</p>
          ${result.marked ? `<div class="chart" style="--columns:${buckets.length}" role="list" aria-label="Динамика плановых действий">
            ${buckets.map((key, index) => {
              const value = summarize(bucketResult.get(key));
              return `<div role="listitem" aria-label="${formatShort(key)} · ${value.done} из ${value.plan}, ${value.marked} отметок" title="${formatShort(key)} · ${value.done}/${value.plan}">
                <span class="chart-bar ${value.marked ? '' : 'no-data'}"><i style="height:${value.progress ?? 0}%"></i></span>
                <small>${index === 0 || index === buckets.length - 1 || (buckets.length <= 8 && index % 2 === 0) ? formatShort(key) : ''}</small>
              </div>`;
            }).join('')}</div>` : '<div class="empty">График появится после первых отметок.</div>'}
        </section>
        <section class="panel stack">
          <div class="split wrap"><h2>По группам</h2><div class="inline">${button('Направления', 'analytics-group', `data-group="direction" aria-pressed="${!filters.source}"`)}
          ${button('Своды', 'analytics-group', `data-group="source" aria-pressed="${filters.source}"`)}</div></div>
          ${Object.entries(groups).map(([id, label]) => {
            const leaf = filters.source ? new Set(RULES.filter(task => task.group === id).flatMap(task => canonicalLeaves(task.id))) : null;
            const value = summarize(all.filter(record => filters.source ? leaf.has(record.id) : BY_ID[record.id].direction === id));
            return `<button class="group-link" data-action="group-rules" data-id="${id}" data-source="${filters.source}">
              <span><strong>${label}</strong><small>${value.done}/${value.plan} в плане · ${value.marked} отметок</small></span>${icon('chevron')}</button>`;
          }).join('')}
        </section>
      </div>
      <div class="stack">
        ${[['reflection', 'Самоанализ'], ['event', 'Ситуации']].map(([key, title]) => {
          const values = observed[key], count = values.done + values.partial + values.missed;
          return `<section class="panel stack"><h2>${title}</h2><p class="muted">${count ? `${count} наблюдений с оценкой` : 'Наблюдений с оценкой пока нет'}</p>
            <div class="metric-grid small-grid">${Object.entries(values).map(([id, value]) =>
              `<div><strong>${value}</strong><small>${REVIEW_LABELS[id]}</small></div>`).join('')}</div></section>`;
        }).join('')}
        <section class="panel stack">
          <h2>Вьяпака шауча</h2>
          <p class="muted">Перед практикой, едой и сном. Учтены отдельные случаи.</p>
          <div class="metric-grid">${Object.entries(observed.shaoca).map(([id, value]) =>
            `<div><strong>${value}</strong><small>${LABELS[id]}</small></div>`).join('')}</div>
        </section>
        <section class="panel stack"><h2>Регулярность</h2><p class="muted">Текущая серия · ${reward.current} ${dayWord(reward.current)}<br>Лучшая серия · ${reward.best} ${dayWord(reward.best)}</p>
          ${weekStrip(state, today)}${button('Открыть недельный итог', 'weekly-review', '', 'primary')}</section>
        <section class="panel stack"><h2>По отдельным практикам</h2>${insights(all)}</section>
      </div>
    </div>`;
}
function insights(rows) {
  if (!rows.some(row => row.status !== 'empty')) return '<p class="muted">Когда появятся отметки, здесь будут видны регулярные практики и пробелы в учёте.</p>';
  const group = new Map();
  for (const row of rows) {
    if (!group.has(row.id)) group.set(row.id, []);
    group.get(row.id).push(row);
  }
  const scores = [...group.entries()].map(([id, records]) => [id, summarize(records)]);
  const kinds = [
    ['Чаще выполнялись', 'done'], ['Отмечены трудности', 'missed'], ['Мало данных', 'empty']
  ];
  return kinds.map(([label, key]) => {
    const found = scores.filter(([, count]) => count[key] > 0).sort((a, b) => b[1][key] - a[1][key]).slice(0, 2);
    return found.length ? `<div><h3>${label}</h3>${found.map(([id, score]) =>
      `<button class="group-link" data-action="detail" ${attrsId(id)}><span>${esc(BY_ID[id].label)}</span><b>${score[key]}/${score.plan}</b></button>`).join('')}</div>` : '';
  }).join('');
}

export function weekStrip(state, key) {
  const first = weekStart(key);
  return `<div class="week-strip">${WEEKDAYS.map((day, index) => {
    const date = shiftDay(first, index);
    const closed = dayLog(state, date).closed;
    const paused = state.pauses[date];
    return `<div aria-label="${day} · ${closed ? 'завершён' : paused ? 'пауза' : 'без отметки'}"><small>${day}</small>
      <span class="${closed ? 'closed' : paused ? 'paused' : ''} ${date === key ? 'current' : ''}">${closed ? icon('check') : paused ? icon('pause') : Number(date.slice(8))}</span></div>`;
  }).join('')}</div>`;
}
function matches(task, query) {
  const text = query.trim().toLocaleLowerCase('ru').replaceAll('ё', 'е');
  return !text || [task.id, task.title, task.sourceText, task.description, GROUPS[task.group], task.n]
    .join(' ').toLocaleLowerCase('ru').replaceAll('ё', 'е').includes(text);
}
export function rulesRows(context) {
  const { state, selected, ruleFilters: f } = context;
  const pool = RULES.filter(task => {
    const mode = scheduleAt(state, task.id, selected).mode;
    return matches(task, f.query) && [task.group, 'all'].includes(f.group) && [task.direction, 'all'].includes(f.direction) &&
      [mode, 'all'].includes(f.mode) && [statusOf(state, selected, task.id), 'all'].includes(f.status) &&
      (f.activity === 'all' || (f.activity === 'active' ? !['off', 'reference'].includes(mode) : ['off', 'reference'].includes(mode)));
  });
  return `<p class="muted results-count" aria-live="polite">${pool.length} из ${RULES.length} правил</p>${Object.entries(GROUPS).map(([id, title]) => {
    const rules = pool.filter(task => task.group === id);
    if (!rules.length) return '';
    return `<section class="rule-group"><h2>${title}</h2><div class="panel rule-list">${rules.map(task => {
      const mode = scheduleAt(state, task.id, selected).mode;
      const number = task.group === 'yn' ? (task.n <= 5 ? 'Я' + task.n : 'Н' + (task.n - 5)) : task.n;
      return `<button class="rule-row" data-action="detail" ${attrsId(task.id)}><span class="rule-number">${number}</span>
        <span><strong>${esc(task.title)}</strong><small>${MODES[mode]} · ${DIRECTIONS[task.direction]}</small></span>
        ${status(statusOf(state, selected, task.id))}${icon('chevron')}</button>`;
    }).join('')}</div></section>`;
  }).join('') || '<p class="panel empty">Подходящих правил нет.</p>'}`;
}
export function rulesPage(context) {
  const f = context.ruleFilters;
  const selects = { group: [GROUPS, 'Все своды'], direction: [DIRECTIONS, 'Все направления'], mode: [MODES, 'Все способы учёта'],
    status: [LABELS, 'Все статусы'], activity: [{ active: 'Активные', inactive: 'Неактивные' }, 'Любая активность'] };
  return `${basicHeader('Правила', 'Каталог LFT/LPT')}
    <div class="panel filters-panel">
      <label class="search-field">${icon('search')}<input type="search" id="ruleQuery" aria-label="Поиск по правилам"
        placeholder="Найти по названию, номеру или тексту" value="${esc(f.query)}"></label>
      <div class="filter-grid">${Object.entries(selects).map(([id, [values, title]]) =>
        `<select data-rule-filter="${id}" aria-label="${title}">${options(values, f[id], title)}</select>`).join('')}</div>
    </div><div id="rulesRows" class="stack">${rulesRows(context)}</div>`;
}
export function situationResults(context, query) {
  return RECORDABLE.filter(task => scheduleAt(context.state, task.id, context.selected).mode === 'event' && matches(task, query))
    .map(task => `<button class="group-link" data-action="detail" ${attrsId(task.id)}><span>${esc(task.label)}</span>${icon('chevron')}</button>`)
    .join('') || '<p class="empty">Подходящих правил нет.</p>';
}
