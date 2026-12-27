import { BY_ID, DIRECTIONS, EVENT_RULES, GROUPS, LABELS, MODES, QUESTS, RECORDABLE, REVIEW_LABELS,
  SHAOCA, SHAOCA_EVENTS, SHAOCA_PRACTICES, SOURCE_URL, TASKS, TEXT_LIMIT } from './rules.js';
import { formatDay, formatShort, localTime, shiftDay, weekStart, WEEKDAYS } from './dates.js';
import { elapsedSeconds, entry, events, shaocaOccurrences, statusOf } from './model.js';
import { questProgress } from './analytics.js';
import { scheduleAt } from './schedule.js';
import { attrsId, bar, button, dayWord, digits, esc, icon, iconButton, medallion, offIf, options, situationResults, status, taskRow, weekStrip } from './ui.js';

export const heading = (title, sub = '') => `<header class="dialog-head"><div><h2 id="modalHeading">${esc(title)}</h2>
  ${sub ? `<p class="muted">${esc(sub)}</p>` : ''}</div>${iconButton('close', 'Закрыть', 'close-modal')}</header>`;
const textField = (label, name, value, extra = '') => `<label class="field">${label}<input name="${name}" value="${esc(value)}" ${extra}></label>`;
const submit = text => `<button class="button primary" type="submit">${text}</button>`;
const number = (label, key, value, min, max) => textField(label, key, value, `type="number" min="${min}" max="${max}" required`);
const timerText = state => digits(elapsedSeconds(state.timer));
const shaocaLabel = { ...SHAOCA_PRACTICES, ...SHAOCA_EVENTS };

function history(state, task) {
  const keys = Object.keys(state.logs).sort().reverse().filter(key => {
    const log = state.logs[key];
    return log.entries[task.id] || log.situations[task.id]?.length ||
      (task.id === SHAOCA && shaocaOccurrences(state, key).length) ||
      (task.mode === 'linked' && !['empty', 'unscheduled', 'off'].includes(statusOf(state, key, task.id)));
  });
  return keys.length ? keys.slice(0, 60).map(key => {
    const item = entry(state, key, task.id);
    const list = task.id === SHAOCA && scheduleAt(state, SHAOCA, key).mode === 'event'
      ? shaocaOccurrences(state, key) : events(state, key, task.id);
    return `<article class="history-entry">
      <div class="split wrap"><button class="button text-button" data-action="history-date" data-day="${key}" ${attrsId(task.id)}>${formatShort(key)} ${key.slice(0, 4)}</button>
        ${status(statusOf(state, key, task.id))}</div>
      ${item.count > 0 && (item.target > 1 || task.target > 1) ? `<small>${item.count}/${item.target ?? task.target} ${task.unit === 'minutes' ? 'мин' : 'раз'}</small>` : ''}
      ${item.times.length ? `<small>${item.times.map(value => esc(value.time)).join(' · ')}</small>` : ''}
      ${item.note ? `<p class="preserve">${esc(item.note)}</p>` : ''}
      ${list.map(event => `<small>${event.occasion ? esc(shaocaLabel[event.occasion]) + ' · ' : ''}${event.legacyTime || !event.time ? 'Время неизвестно' : esc(event.time)} · ${task.id === SHAOCA ? LABELS[event.status] : REVIEW_LABELS[event.status]} ${esc(event.note)}</small>`).join('')}
    </article>`;
  }).join('') : '<p class="muted">Записей пока нет.</p>';
}

function practiceShaocaList(context, linked) {
  const active = context.selected <= context.today;
  const labels = Object.fromEntries(['empty', 'done', 'partial', 'missed', 'na'].map(key => [key, LABELS[key]]));
  if (!linked.length) return '<p class="muted">Отметки перед садханой и асанами появятся рядом с соответствующими повторениями.</p>';
  return `<div class="shaoca-sheet">${linked.map(item => {
    const label = `${shaocaLabel[item.occasion]} № ${item.index + 1}`;
    return `<article class="history-entry">
      <div><strong>${label}</strong><small>${item.time ? esc(item.time) : 'Время не указано'}</small></div>
      <select aria-label="${label}" data-shaoca-practice="${item.practice}" data-shaoca-index="${item.index}" ${offIf(!active)}>
        ${options(labels, item.status)}</select>
    </article>`;
  }).join('')}</div>`;
}

function eventEditor(context, task, editing) {
  const { state, selected, today } = context;
  const list = events(state, selected, task.id);
  const event = list.find(value => value.id === editing);
  const active = selected <= today;
  const isShaoca = task.id === SHAOCA;
  const choices = isShaoca ? Object.fromEntries(['done', 'partial', 'missed', 'na', 'empty'].map(key => [key, LABELS[key]])) : { ...REVIEW_LABELS };
  const linked = isShaoca ? shaocaOccurrences(state, selected).filter(item => item.practice) : [];
  if (!isShaoca) delete choices.empty;
  if (!isShaoca && list.some(item => item.status !== 'na' && item.id !== event?.id)) delete choices.na;
  return `${isShaoca ? `<h3>Перед садханой и асанами</h3>${practiceShaocaList(context, linked)}` : ''}
    <h3>${isShaoca ? 'Перед едой и сном' : 'Ситуации за ' + formatShort(selected)}</h3>
    ${list.map(item => `<div class="history-entry">
      <div class="split wrap"><strong>${isShaoca && item.occasion ? esc(shaocaLabel[item.occasion]) + ' · ' : ''}${item.legacyTime ? 'Время неизвестно' : esc(item.time)} · ${(isShaoca ? LABELS : REVIEW_LABELS)[item.status]}</strong>
        <div class="inline">${active ? button('Изменить', 'edit-event', `data-event="${esc(item.id)}"`, 'text-button') : ''}
          ${active ? button('Удалить', 'delete-event', `data-event="${esc(item.id)}"`, 'text-button') : ''}</div></div>
      ${item.note ? `<p class="preserve">${esc(item.note)}</p>` : ''}</div>`).join('')}
    ${active ? `<form data-form="event" class="stack tight">
      <input type="hidden" name="eventId" value="${esc(event?.id)}">
      ${isShaoca ? `<label class="field">Перед чем<select name="occasion">${options(SHAOCA_EVENTS, event?.occasion ?? 'meal')}</select></label>` : ''}
      <div class="field-grid"><label class="field">Как прошло<select name="status">${options(choices, event?.status ?? 'done')}</select></label>
        ${textField('Время', 'time', event?.time ?? localTime(), 'type="time" required')}</div>
      <label class="field">Комментарий<textarea name="note" rows="2" maxlength="${TEXT_LIMIT}">${esc(event?.note)}</textarea></label>
      <div class="inline wrap">${submit(event ? 'Сохранить правки' : isShaoca ? 'Добавить отметку' : 'Добавить ситуацию')}
        ${event ? button('Отмена', 'edit-event', 'data-event="" type="button"') : ''}</div>
    </form>` : '<p class="muted">Этот день ещё не начался.</p>'}`;
}
function regularEditor(context, task) {
  const { state, selected, today } = context;
  const schedule = scheduleAt(state, task.id, selected);
  const item = entry(state, selected, task.id);
  const mark = statusOf(state, selected, task.id);
  const verbs = schedule.mode === 'reflection' ? REVIEW_LABELS : LABELS;
  const future = selected > today;
  const quantitative = schedule.target > 1 || task.unit === 'minutes';
  const choices = ['done', 'partial', 'missed', 'na', 'empty'].filter(value => !quantitative || value !== 'done');
  const timer = task.unit === 'minutes';
  const linkedShaoca = Object.hasOwn(SHAOCA_PRACTICES, task.id) && scheduleAt(state, SHAOCA, selected).mode === 'event';
  return `<h3>Отметка за ${formatShort(selected)}</h3>
    ${mark === 'unscheduled' ? '<p class="muted">Действие вне плана можно записать для истории.</p>' : ''}
    <div class="status-options">${choices.map(value => button(verbs[value], 'status',
      `data-status="${value}" aria-pressed="${mark === value}" ${offIf(future)}`)).join('')}</div>
    ${quantitative ? `<form data-form="count" class="count-form">
      <div class="field-grid">${number(timer ? 'Минуты' : 'Повторения', 'count', item.count, 0, 1440)}
        ${timer ? '' : textField('Время новых повторений', 'time', localTime(), 'type="time" required')}</div>
      ${button('Сохранить количество', 'noop', `type="submit" ${offIf(future)}`, 'primary')}
      <small>Цель: ${schedule.target} ${timer ? 'мин' : 'раз'}</small>
    </form>` : ''}
    ${timer ? `<div class="timer-tools"><strong data-timer>${timerText(state)}</strong>
      ${button(state.timer?.started != null ? 'Пауза' : state.timer ? 'Продолжить' : 'Начать', 'timer-toggle',
        offIf(selected !== today || (state.timer && state.timer.day !== selected)))}
      ${button('Записать минуты', 'timer-save', offIf(!state.timer || state.timer.day !== selected))}
      ${state.timer ? button('Сбросить', 'timer-reset', '', 'text-button') : ''}
      ${state.timer && state.timer.day !== selected ? `<small>Таймер относится к ${formatShort(state.timer.day)}.${button('Открыть дату', 'history-date', `data-day="${state.timer.day}" ${attrsId(task.id)}`, 'text-button')}</small>` : ''}
    </div>` : ''}
    ${quantitative && item.times.length ? `<details class="sub-details"><summary>Время повторений (${item.times.length})</summary>
      <div class="time-list">${item.times.map((record, index) => `<label>${index + 1}<input type="time" data-time-index="${index}" value="${record.legacyTime ? '' : esc(record.time)}" ${offIf(future)}></label>`).join('')}</div></details>` : ''}
    ${linkedShaoca && item.count ? `<details class="sub-details"><summary>Вьяпака шауча перед каждым повторением</summary>
      ${practiceShaocaList(context, shaocaOccurrences(state, selected).filter(item => item.practice === task.id))}</details>` : ''}
    <label class="field">Комментарий<textarea id="entryNote" rows="3" maxlength="${TEXT_LIMIT}" ${offIf(future)}>${esc(item.note)}</textarea></label>`;
}
function scheduleForm(context, task) {
  const { state, today } = context;
  const draft = context.scheduleDraft?.id === task.id ? context.scheduleDraft : null;
  const schedule = draft ? draft.values : scheduleAt(state, task.id, today);
  const available = EVENT_RULES.has(task.id) ? { event: MODES.event, off: MODES.off } : { ...MODES };
  delete available.linked;
  delete available.reference;
  const free = ['event', 'reflection', 'flexible', 'off'].includes(schedule.mode);
  return `<form data-form="schedule" class="stack tight">
    <p class="muted">${EVENT_RULES.has(task.id) ? 'Для этого правила ведётся учёт по каждому случаю.' :
      'Стартовые параметры можно изменить. Дхармачакра по умолчанию в воскресенье.'}</p>
    <div class="field-grid"><label class="field">Способ учёта<select name="mode" id="scheduleMode">${options(available, schedule.mode)}</select></label>
      ${textField('Действует с', 'from', draft?.date ?? today, `min="${today}" type="date" required`)}</div>
    ${schedule.mode === 'weekly' ? `<fieldset class="weekday-fields"><legend>Дни недели</legend>${WEEKDAYS.map((day, index) =>
      `<label><input type="checkbox" name="day" value="${index}" ${schedule.days.includes(index) ? 'checked' : ''}>${day}</label>`).join('')}</fieldset>` : ''}
    ${schedule.mode === 'monthly' ? number('Число месяца', 'monthday', schedule.monthday, 1, 31) : ''}
    ${schedule.mode === 'interval' ? number('Интервал в днях', 'every', schedule.every, 1, 365) : ''}
    ${schedule.mode.startsWith('quota') ? number('Дней с выполненной практикой за период', 'quota', schedule.quota, 1, schedule.mode === 'quotaWeek' ? 7 : 31) : ''}
    ${free ? '' : number(task.unit === 'minutes' ? 'Цель в минутах' : 'Цель повторений за день', 'target', schedule.target, 1, task.unit === 'minutes' ? 1440 : 24)}
    ${task.id === 'sadhana' && !free ? textField('Начало каждого слота (через пробел)', 'slots', schedule.slots.join(' '), 'placeholder="06:00 12:00 18:00 21:00"') : ''}
    ${task.id === 'sadhana' && !free ? '<small>Слот включает час после указанного времени. Одна отметка закрывает один слот.</small>' : ''}
    ${task.id === 'p16.15' ? '<small>Если день меняется, укажите согласованный с ачарьей день.</small>' : ''}
    ${schedule.mode === 'off' ? textField('Возобновить с даты по желанию', 'resume', draft?.resume ?? '', `type="date" min="${shiftDay(today, 1)}"`) : ''}
    ${submit('Сохранить расписание')}
  </form>`;
}

export function detailDialog(context, id, editing) {
  const task = BY_ID[id];
  const { state, selected } = context;
  const schedule = scheduleAt(state, id, selected);
  const mode = schedule.mode;
  const links = task.links.filter(link => !BY_ID[link].retired);
  const relations = [...new Set([...task.related, ...TASKS.filter(item => item.related.includes(id)).map(item => item.id)])];
  const section = task.group ? GROUPS[task.group] + ' · № ' + task.n : 'Учетный подпункт';
  const recordable = !['linked', 'reference', 'off'].includes(mode);
  return `${heading(task.label, section + ' · ' + DIRECTIONS[task.direction])}
    <div class="label-line">${status(statusOf(state, selected, id))}<small>${MODES[mode]}</small></div>
    ${task.description ? `<p class="muted">${esc(task.description)}</p>` : ''}
    ${recordable ? (mode === 'event' ? eventEditor(context, task, editing) : regularEditor(context, task)) : ''}
    ${mode === 'reference' ? '<p class="info">Справочная позиция. Она доступна для чтения и исключена из плана, XP и напоминаний.</p>' : ''}
    ${mode === 'off' ? '<p class="info">Действие отключено на выбранную дату. Прошлые записи доступны в истории.</p>' : ''}
    ${task.relationship === 'journal' ? button('Открыть вечерний дневник', 'tab', 'data-tab="review"') : ''}
    ${links.length ? `<details class="sub-details" open><summary>Связанные отметки (${links.length})</summary>
      <p class="muted">${task.relationship === 'timing' ? 'Соблюдение времени вычисляется по отметкам садханы и настроенным слотам.' :
        task.relationship === 'same_action' ? 'Статус берётся из общей записи.' : 'Статус зависит от всех применимых подпунктов.'}</p>
      ${links.map(link => taskRow(context, BY_ID[link], true)).join('')}</details>` : ''}
    ${relations.length ? `<details class="sub-details"><summary>Похожие правила (${relations.length})</summary>
      <p class="muted">Эти правила учитываются отдельно.</p>
      ${relations.map(link => button(esc(BY_ID[link].title), 'detail', attrsId(link), 'text-button')).join('')}</details>` : ''}
    ${task.sourceText ? `<details class="sub-details"><summary>Формулировка источника</summary><p class="preserve source-quote">${esc(task.sourceText)}</p>
      ${SOURCE_URL ? `<a href="${esc(SOURCE_URL)}" target="_blank" rel="noopener noreferrer">Открыть исходный PDF</a>` : ''}</details>` : ''}
    <details class="sub-details"><summary>История</summary>${history(state, task)}</details>
    ${!['linked', 'reference'].includes(task.mode) ? `<details class="sub-details" ${context.scheduleDraft ? 'open' : ''}>
      <summary>Расписание и применимость</summary>${scheduleForm(context, task)}</details>` : ''}`;
}

export function rewardsDialog(context) {
  const { state, selected, today, reward } = context;
  const week = weekStart(selected);
  const quest = questProgress(state, week, today);
  const achievements = [
    ['Первый шаг', 'Завершённый день', reward.days, 1, 'star'],
    ['В ритме', 'Дни самоанализа', reward.days, 7, 'flame'],
    ['Устойчивость', 'Дни самоанализа', reward.days, 30, 'leaf'],
    ['Осознанность', 'Содержательные рефлексии', reward.reflections, 30, 'moon'],
    ['Служение', 'Посильные дела', reward.service, 10, 'hands'],
    ['Постоянство', 'Дни самоанализа', reward.days, 100, 'lotus']
  ];
  return `${heading('Достижения', 'За регулярность практики и дневника')}
    <div class="panel level-card">${medallion(reward.level)}<span><span class="split"><strong>Уровень ${reward.level}</strong><b>${reward.xp} XP</b></span>
    ${bar(reward.progress, 100, 'Опыт уровня')}<small>${reward.next ? `До следующего уровня ${reward.next} XP` : 'Максимальный уровень'}</small></span></div>
    <h3>Серия самоанализа</h3><div class="label-line"><b>${reward.current} ${dayWord(reward.current)}</b><small>Лучшая серия · ${reward.best}</small></div>
    ${weekStrip(state, selected)}${button(state.pauses[selected] ? 'Снять паузу с даты' : 'Пауза серии на эту дату', 'pause-day', '', 'text-button')}
    <h3>Задание недели</h3><p class="muted">${formatShort(week)} — ${formatShort(shiftDay(week, 6))} · ${esc(QUESTS[quest.id].description)}</p>
    <div class="split"><b>${quest.progress}/${quest.goal || '—'}</b><span>${quest.complete ? 'Получено 30 XP' : '+30 XP'}</span></div>
    ${bar(quest.progress, quest.goal, 'Недельное задание')}
    <form class="inline wrap" data-form="quest"><select aria-label="Задание недели" name="quest" ${offIf(week !== weekStart(today))}>${options(
      Object.fromEntries(Object.entries(QUESTS).map(([id, value]) => [id, value.name])), quest.id)}</select>${week === weekStart(today) ? submit('Выбрать') : ''}</form>
    ${button('Недельный итог', 'weekly-review', '', 'text-button')}
    <h3>Коллекция медалей</h3><div class="achievements">${achievements.map(([name, text, count, goal, symbol]) =>
      `<article>${medallion(icon(symbol), count >= goal ? '' : 'locked')}<strong>${name}</strong><small>${text} · ${Math.min(count, goal)}/${goal}</small></article>`).join('')}</div>`;
}

export function settingsDialog(context) {
  const { state, profile, syncLabel, installPrompt, pagesOnly } = context;
  const rem = state.settings.reminders;
  const check = (name, label, active) => `<label class="inline-field"><input type="checkbox" name="${name}" ${active ? 'checked' : ''}> ${label}</label>`;
  return `${heading('Настройки')}
    <div class="panel cloud-card"><div class="tile-icon">${icon('user')}</div><div><strong>${esc(profile?.name || state.settings.displayName || 'Локальный дневник')}</strong>
      <p class="muted">${esc(syncLabel)}</p></div></div>
    ${pagesOnly ? `<small>Записи хранятся в этом браузере. Для переноса на другое устройство используйте экспорт и импорт JSON.</small>
      ${button('Изменить имя', 'local-profile')}` : `<div class="inline wrap">
      ${profile ? button('Синхронизировать', 'sync-now') + button('Выйти', 'logout') : button('Войти для синхронизации', 'sign-in', '', 'primary')}
    </div>
    ${profile ? '' : '<small>Чтобы перенести локальные отметки в профиль, экспортируйте копию и импортируйте её после входа.</small>'}`}
    <details class="sub-details"><summary>Основные практики</summary>
      <form class="stack tight" data-form="core"><p class="muted">На главном экране появятся выбранные действия, запланированные на эту дату.</p>
      <div class="selection-list">${RECORDABLE.filter(task => !task.retired && !['reflection', 'event'].includes(scheduleAt(state, task.id, context.today).mode))
        .map(task => check(task.id, esc(task.label), state.settings.core.includes(task.id))).join('')}</div>${submit('Сохранить')}</form>
    </details>
    <details class="sub-details"><summary>Быстрые вопросы самоанализа</summary>
      <form class="stack tight" data-form="quick"><p class="muted">Выберите до восьми вопросов.</p>
      <div class="selection-list">${RECORDABLE.filter(task => ['reflection', 'event'].includes(task.mode))
        .map(task => check(task.id, esc(task.label), state.settings.quick.includes(task.id))).join('')}</div>${submit('Сохранить')}</form>
    </details>
    <details class="sub-details"><summary>Напоминания и внешний вид</summary>
      <form class="stack tight" data-form="preferences">
        ${check('enabled', 'Напоминания в открытом приложении', rem.enabled)}
        <div class="field-grid">${textField('Утром', 'morning', rem.morning, 'type="time" required')}
          ${textField('Вечером', 'evening', rem.evening, 'type="time" required')}
          ${textField('Тихие часы с', 'quietStart', rem.quietStart, 'type="time" required')}
          ${textField('Тихие часы до', 'quietEnd', rem.quietEnd, 'type="time" required')}</div>
        <small>Напоминания появляются, пока сайт открыт.</small>
        ${check('animate', 'Анимация', state.settings.animate)}${check('rewards', 'Награды на главной', state.settings.rewards)}
        ${submit('Сохранить настройки')}
      </form>
    </details>
    <details class="sub-details"><summary>Резервная копия и данные</summary><div class="inline wrap">
      ${button('Экспорт JSON', 'export')}${button('Импорт JSON', 'import')}${button(profile ? 'Удалить аккаунт' : 'Удалить локальный дневник', 'delete-profile', '', 'danger')}</div></details>
    <details class="sub-details"><summary>Установить как приложение</summary>
      ${installPrompt ? button('Установить «Путь»', 'install', '', 'primary') :
        '<p class="muted">В меню Chrome на Android выберите «Установить приложение» или «Добавить на главный экран».</p>'}</details>`;
}

export function authScreen(register, error, cloud) {
  return `<main class="auth-page"><section class="auth-card panel">
    <div class="brand">${icon('lotus')} <span>Путь</span></div><h1>${register ? 'Создать профиль' : 'Открыть дневник'}</h1>
    <p class="muted">Дневник духовной дисциплины</p>
    <form class="stack" data-form="auth">
      ${textField('Имя', 'name', '', 'autocomplete="username" required minlength="2" maxlength="40"')}
      ${textField('Личный код', 'password', '', `type="password" autocomplete="${register ? 'new-password' : 'current-password'}" required ${register ? 'minlength="12"' : ''} maxlength="120"`)}
      ${register && cloud ? textField('Приглашение', 'invite', '', 'type="password" autocomplete="off"') : ''}
      ${register ? '<small>Используйте код от 12 символов. Сохраните его для входа с другого устройства.</small>' : '<small>Устройство запомнит вход. На другом устройстве укажите то же имя и личный код.</small>'}
      <p id="authError" class="error" role="alert">${esc(error)}</p>${submit(register ? 'Создать профиль' : 'Войти')}
    </form>
    ${button(register ? 'У меня есть профиль' : 'Создать профиль', 'auth-mode', '', 'text-button')}
    ${button('Открыть локальный дневник', 'local-mode', '', 'text-button')}
  </section></main>`;
}
export const situationDialog = context => `${heading('Записать ситуацию', formatDay(context.selected))}
  <input id="situationQuery" type="search" aria-label="Поиск по ситуациям" placeholder="Например, благодарность">
  <div id="situationResults" class="search-results">${situationResults(context, '')}</div>`;

export function localProfileDialog(context) {
  const name = context.state.settings.displayName ?? '';
  return `${heading('Как к вам обращаться?')}
    <form class="stack" data-form="local-profile">
      ${textField('Ваше имя', 'name', name, 'autocomplete="given-name" maxlength="40" required')}
      <p class="muted">Эта версия запоминает имя и дневник на этом устройстве. Для входа с любого устройства нужен облачный профиль.</p>
      <div class="inline wrap">${submit('Сохранить имя')}${button('Продолжить без имени', 'skip-local-profile', 'type="button"', 'text-button')}</div>
    </form>`;
}
