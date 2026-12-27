import { BY_ID, QUESTS } from './rules.js';
import { dateKey, formatDay, isDay, isTime, localTime, monthStart, shiftDay, shiftMonth, weekStart } from './dates.js';
import { changeSchedule, plannedToday, scheduleAt } from './schedule.js';
import {
  changeCount, closeDay, dayLog, deleteEvent, editTime, elapsedSeconds, entry, finishTimer, hasReflection,
  initialState, markPracticeShaoca, saveEvent, setStatus, significant, statusOf, toggleTimer, updateEntry, writeJournal
} from './model.js';
import { obligations, rewards, summarize } from './analytics.js';
import { readBackup, validate } from './backup.js';
import { forgetProfile, guest, lastProfile, loadProfile, remember, saveProfile } from './storage.js';
import { api, equal, mergeSnapshots } from './sync.js';
import {
  analyticsPage, button, calendarPage, digits, esc, nav, reviewPage, reviewRows, rulesPage, rulesRows,
  situationResults, todayPage
} from './ui.js';
import { authScreen, detailDialog, heading, localProfileDialog, rewardsDialog, settingsDialog, situationDialog } from './dialogs.js';

const root = document.querySelector('#app');
const dialog = document.querySelector('#dialog');
const toast = document.querySelector('#toast');
const unpack = document.querySelector('#importFile');
const buildMode = document.querySelector('meta[name="put-hosted"]').content;
const hosted = buildMode === 'yes';
const pagesOnly = buildMode === 'pages';
const params = new URLSearchParams(location.search);
const cloudEnabled = !pagesOnly && (hosted || params.has('cloud'));
const pages = { today: todayPage, calendar: calendarPage, review: reviewPage, rules: rulesPage, analytics: analyticsPage };
const emptyFilters = () => ({ query: '', group: 'all', direction: 'all', mode: 'all', status: 'all', activity: 'all' });
let profile = null;
let scope = guest;
let documentState = { state: initialState(), base: null, revision: 0, generation: 0 };
let tab = 'today';
let selected = dateKey();
let month = monthStart(selected);
let showAuth = false;
let register = false;
let authError = '';
let modal = null;
let detailId = null;
let editingEvent = null;
let scheduleDraft = null;
let ruleFilters = emptyFilters();
let reviewAll = false;
let reviewEmpty = false;
let reviewQuery = '';
let expanded = false;
let filters = { period: 'month', from: month, to: selected, source: false };
let installPrompt = null;
let syncLabel = 'Сохранено на этом устройстве';
let conflict = null;
let pendingImport = null;
let busy = Promise.resolve();
let syncTimer;
let toastTimer;
let durable = true;
let lastDay = selected;
let rendered = false;
const reminded = new Set();

const state = () => documentState.state;
const context = () => ({
  state: state(), selected, today: dateKey(), month, reward: rewards(state()), expanded, filters, profile, syncLabel,
  ruleFilters, reviewAll, reviewEmpty, reviewQuery, installPrompt, scheduleDraft, pagesOnly
});
function notify(message) {
  toast.textContent = message;
  if (dialog.open) {
    dialog.querySelector('.dialog-notice')?.remove();
    const notice = document.createElement('p');
    notice.className = 'dialog-notice';
    notice.setAttribute('role', 'status');
    notice.textContent = message;
    dialog.prepend(notice);
    setTimeout(() => notice.remove(), 4200);
  }
  toast.classList.add('visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('visible'), 4200);
}
function setSyncLabel(label) {
  syncLabel = label;
  const surface = root.querySelector('[data-sync-label]');
  if (surface) surface.textContent = label;
  const inDialog = dialog.querySelector('.cloud-card p');
  if (inDialog) inDialog.textContent = label;
}
function render() {
  rendered = true;
  root.dataset.motion = String(state().settings.animate);
  if (showAuth) {
    root.innerHTML = authScreen(register, authError, hosted);
    return;
  }
  root.innerHTML = `<main class="app-main" id="main">${pages[tab](context())}
    <footer><span data-sync-label>${esc(syncLabel)}</span></footer></main>${nav(tab)}`;
}
function navigate(next) {
  if (!pages[next]) return;
  tab = next;
  closeModal();
  render();
  scrollTo(0, 0);
}
function selectDay(key) {
  if (!isDay(key)) return;
  selected = key;
  month = monthStart(key);
  expanded = false;
  scheduleDraft = null;
  render();
}
function showModal(type, redraw = false) {
  const offset = redraw && modal === type ? dialog.scrollTop : 0;
  modal = type;
  const c = context();
  const week = weekStart(selected);
  const localDialogs = {
    detail: () => detailDialog(c, detailId, editingEvent),
    settings: () => settingsDialog(c),
    rewards: () => rewardsDialog(c),
    situation: () => situationDialog(c),
    'local-profile': () => localProfileDialog(c),
    spiritual: () => `${heading('Духовная дата', formatDay(selected))}
      <form class="stack" data-form="spiritual"><label class="field">Название
      <input name="name" maxlength="80" placeholder="Например, пурнима" value="${esc(state().spiritualDates[selected])}"></label>
      <small>Дата добавляется вручную и показывается в календаре.</small>
      <button class="button primary" type="submit">Сохранить</button>
      ${state().spiritualDates[selected] ? button('Удалить отметку', 'remove-spiritual', 'type="button"', 'text-button') : ''}</form>`,
    week: () => {
      const result = summarize(obligations(state(), week, shiftDay(week, 6)));
      return `${heading('Недельный итог', formatDay(week) + ' — ' + formatDay(shiftDay(week, 6)))}
        <p class="muted">Выполнено ${result.done} из ${result.plan}. Отмечено ${result.marked} действий.</p>
        <form class="stack" data-form="week"><label class="field">Что получилось? Что требует внимания? Какая цель на следующую неделю?
        <textarea name="note" rows="6" maxlength="20000">${esc(state().reviews[week])}</textarea></label>
        <button class="button primary" type="submit" ${selected > dateKey() && week > weekStart(dateKey()) ? 'disabled' : ''}>Сохранить итог</button></form>`;
    },
    import: () => `${heading('Восстановить резервную копию')}<p>Импорт заменит записи и настройки этого профиля содержимым файла.</p>
      <div class="inline wrap">${button('Скачать текущую копию', 'export')}${button('Заменить данные', 'confirm-import', '', 'danger')}</div>`,
    remove: () => `${heading(profile ? 'Удалить аккаунт' : 'Удалить локальный дневник')}
      <p>Дневник, настройки и награды будут удалены ${profile ? 'с сервера. Вход на других устройствах прекратится.' : 'с этого устройства.'}</p>
      <div class="inline wrap">${button('Скачать резервную копию', 'export')}</div>
      <form class="stack" data-form="remove">
        ${profile ? '<label class="field">Личный код<input name="password" type="password" autocomplete="current-password" required></label>' : ''}
        <label class="inline-field"><input name="confirm" type="checkbox" required> Подтверждаю удаление</label>
        <button class="button danger" type="submit">Удалить данные</button></form>`,
    conflict: () => `${heading('Правки с двух устройств')}<p>В ${conflict?.count ?? 0} местах изменены одни и те же данные. Выберите, какую версию этих правок оставить. Остальные изменения будут объединены.</p>
      <div class="stack tight">${button('Скачать локальную копию', 'export')}${button('Скачать облачную копию', 'export-remote')}
      ${button('Оставить правки этого устройства', 'resolve', 'data-choice="local"', 'primary')}
      ${button('Оставить облачные правки', 'resolve', 'data-choice="remote"')}</div>`
  };
  if (!localDialogs[type]) return;
  dialog.innerHTML = localDialogs[type]();
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = offset;
}
function closeModal() {
  if (dialog.open) dialog.close();
  modal = null;
  detailId = null;
  editingEvent = null;
  scheduleDraft = null;
}

function queue(operation) {
  busy = busy.then(operation).catch(error => notify(error.message || 'Действие не удалось'));
  return busy;
}
async function replaceDoc(next) {
  if (!durable) throw Error('Хранилище браузера недоступно. Запись невозможна.');
  documentState = await saveProfile(scope, next);
}
async function mutate(action, { refresh = true, rewardFeedback = true } = {}) {
  const draft = structuredClone(state());
  const before = rewardFeedback && draft.settings.rewards ? rewards(draft).xp : null;
  const changed = action(draft);
  if (changed === false || equal(state(), draft)) return false;
  await replaceDoc({ ...documentState, state: draft });
  if (profile) setSyncLabel('Сохранено здесь · ожидает синхронизации');
  if (refresh) {
    render();
    if (modal) showModal(modal, true);
  }
  if (before !== null) {
    const delta = rewards(draft).xp - before;
    if (delta) notify((delta > 0 ? '+' : '−') + Math.abs(delta) + ' XP');
  }
  if (profile) scheduleSync();
  return true;
}
function scheduleSync(delay = 800) {
  clearTimeout(syncTimer);
  if (profile && !showAuth) syncTimer = setTimeout(() => queue(synchronize), delay);
}
async function saveRemote(remote, local) {
  if (remote.state && !validate(remote.state)) throw Error('Облачная копия не прошла проверку формата');
  if (!remote.state) return local;
  if (remote.revision === local.revision) return local;
  if (!local.base || equal(local.base, local.state)) {
    if (!local.base && local.revision === 0 && !equal(local.state, initialState(local.state.created))) {
      const blank = initialState(local.state.created);
      return mergeRemote(blank, local, remote);
    }
    return { ...local, state: remote.state, base: remote.state, revision: remote.revision };
  }
  return mergeRemote(local.base, local, remote);
}
function mergeRemote(base, local, remote) {
  const { merged, conflicts } = mergeSnapshots(base, local.state, remote.state);
  if (conflicts.length || !validate(merged)) {
    conflict = { remote, base, count: conflicts.length || 1 };
    throw Error('Нужно согласовать изменения');
  }
  return { ...local, state: merged, base: remote.state, revision: remote.revision };
}
async function synchronize() {
  if (!profile || showAuth || conflict) return;
  if (!navigator.onLine) {
    setSyncLabel('Офлайн · изменения сохранены здесь');
    return;
  }
  try {
    setSyncLabel('Синхронизация…');
    const remote = await api('profile');
    if (remote.profile?.id !== profile.id) throw Object.assign(Error('Войдите снова'), { status: 401 });
    const combined = await saveRemote(remote, documentState);
    const changed = !equal(combined.state, documentState.state);
    if (!equal(combined, documentState)) await replaceDoc(combined);
    if (changed) {
      // Do not discard text while the user is typing it in an open editor.
      const editor = document.activeElement;
      if (!editor || !['TEXTAREA', 'INPUT'].includes(editor.tagName)) {
        render();
        if (modal) showModal(modal, true);
      }
    }
    if (!equal(documentState.state, documentState.base ?? initialState(documentState.state.created))) {
      const result = await api('save', { revision: documentState.revision, snapshot: JSON.stringify(documentState.state) });
      if (result.conflict) {
        scheduleSync(250);
        return;
      }
      await replaceDoc({ ...documentState, revision: result.revision, base: documentState.state });
    }
    setSyncLabel('Синхронизировано');
  } catch (error) {
    if (conflict) {
      setSyncLabel('Есть конфликт синхронизации');
      if (!dialog.open) showModal('conflict');
    } else {
      setSyncLabel(error.status === 401 ? 'Для синхронизации войдите снова' : 'Нет связи · изменения сохранены здесь');
    }
  }
}
async function activate(user, { remote = null } = {}) {
  conflict = null;
  scope = user?.id ?? guest;
  profile = user;
  documentState = await loadProfile(scope);
  await remember(user ?? { id: guest });
  showAuth = false;
  authError = '';
  syncLabel = user || pagesOnly ? 'Сохранено на этом устройстве' : 'Локальный дневник';
  if (remote?.state && user) {
    try {
      const combined = await saveRemote(remote, documentState);
      if (!equal(combined, documentState)) await replaceDoc(combined);
    } catch (error) {
      if (!conflict) throw error;
      showModal('conflict');
    }
  }
  render();
  if (pagesOnly && state().settings.displayName === undefined) showModal('local-profile');
  scheduleSync(0);
}
async function initialize() {
  const remembered = await lastProfile();
  if (!cloudEnabled) {
    await activate(null);
    return;
  }
  let remote;
  try { remote = await api('profile'); } catch { /* Cached profile remains usable offline. */ }
  if (remote?.profile) {
    await activate(remote.profile, { remote });
  } else if (remembered?.id === guest) {
    await activate(null);
  } else if (!remote && remembered?.id && remembered.name) {
    await activate(remembered);
    setSyncLabel('Офлайн · данные сохранены на устройстве');
  } else {
    showAuth = true;
    render();
  }
}

function download(snapshot, suffix = '') {
  const url = URL.createObjectURL(new Blob([JSON.stringify(snapshot, null, 2)], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `put-${dateKey()}${suffix}.json`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function refreshReview() {
  const target = document.querySelector('#reviewRows');
  if (target) target.innerHTML = reviewRows(context());
}
function refreshRules() {
  const target = document.querySelector('#rulesRows');
  if (target) target.innerHTML = rulesRows(context());
}
function checkReminder() {
  const now = localTime();
  const { enabled, quietStart, quietEnd, morning, evening } = state().settings.reminders;
  const key = dateKey();
  if (enabled === false || showAuth || document.visibilityState === 'hidden') return;
  const quiet = quietStart < quietEnd ? now >= quietStart && now < quietEnd : quietStart !== quietEnd && (now >= quietStart || now < quietEnd);
  if (quiet) return;
  const need = plannedToday(state(), key).filter(task => statusOf(state(), key, task.id) === 'empty').length;
  const slots = [[morning, 'Есть действия, которые можно отметить сегодня.', need > 0],
    [evening, 'Можно подвести итоги дня.', !dayLog(state(), key).closed]];
  for (const [time, message, useful] of slots) {
    const id = key + time;
    if (time === now && useful && !reminded.has(id)) {
      reminded.add(id);
      notify(message);
    }
  }
}

const actions = {
  tab: ({ tab: next }) => navigate(next),
  'move-day': ({ delta }) => selectDay(shiftDay(selected, Number(delta))),
  today: () => selectDay(dateKey()),
  'pick-day': ({ day }) => selectDay(day),
  month: ({ delta }) => { month = shiftMonth(month, Number(delta)); render(); },
  'close-modal': closeModal,
  detail: ({ id }) => { if (!BY_ID[id] || BY_ID[id].retired) return; detailId = id; editingEvent = null; scheduleDraft = null; showModal('detail'); },
  'history-date': ({ day, id }) => { selectDay(day); actions.detail({ id }); },
  settings: () => showModal('settings'),
  'local-profile': () => showModal('local-profile'),
  'skip-local-profile': async () => {
    await mutate(draft => { draft.settings.displayName = ''; });
    closeModal();
  },
  rewards: () => showModal('rewards'),
  situation: () => showModal('situation'),
  spiritual: () => showModal('spiritual'),
  'weekly-review': () => showModal('week'),
  'remove-spiritual': async (_, day) => { await mutate(draft => { delete draft.spiritualDates[day]; }); closeModal(); },
  'review-mode': ({ mode }) => { reviewAll = mode === 'all'; render(); },
  'close-day': async (_, day) => {
    if (!dayLog(state(), day).closed && !hasReflection(state(), day)) return notify('Добавьте заметку, ответ самоанализа или ситуацию.');
    const closed = !dayLog(state(), day).closed;
    if (await mutate(draft => closeDay(draft, day, closed)) && !state().settings.rewards) notify(closed ? 'День завершён' : 'День открыт для правок');
  },
  'pause-day': (_, day) => mutate(draft => {
    if (draft.pauses[day]) delete draft.pauses[day];
    else draft.pauses[day] = true;
  }),
  toggle: ({ id }, day) => mutate(draft => setStatus(draft, day, id, statusOf(draft, day, id) === 'done' ? 'empty' : 'done')),
  count: ({ id, delta }, day) => mutate(draft => changeCount(draft, day, id, entry(draft, day, id).count + Number(delta))),
  status: ({ status: value }, day, id) => mutate(draft => setStatus(draft, day, id, value)),
  'quick-status': ({ id, status: value }, day) => mutate(draft =>
    setStatus(draft, day, id, statusOf(draft, day, id) === value ? 'empty' : value)),
  'edit-event': ({ event }) => { editingEvent = event || null; showModal('detail', true); },
  'delete-event': ({ event }, day, id) => mutate(draft => deleteEvent(draft, day, id, event)),
  'timer-toggle': (_, day) => mutate(draft => toggleTimer(draft, day)),
  'timer-save': async () => {
    if (!await mutate(draft => finishTimer(draft))) notify('Для записи нужна хотя бы одна минута.');
  },
  'timer-reset': () => mutate(draft => { draft.timer = null; }),
  period: ({ period }) => {
    const today = dateKey();
    const from = { week: weekStart(today), month: monthStart(today), quarter: shiftMonth(today, -2),
      year: today.slice(0, 4) + '-01-01', custom: filters.from }[period];
    filters = { ...filters, period, from, to: today };
    render();
    if (period === 'custom') document.querySelector('#from')?.focus();
  },
  'analytics-group': ({ group }) => { filters.source = group === 'source'; render(); },
  'group-rules': ({ id, source }) => {
    ruleFilters = { ...emptyFilters(), [source === 'true' ? 'group' : 'direction']: id };
    navigate('rules');
  },
  export: () => download(state()),
  'export-remote': () => conflict?.remote.state && download(conflict.remote.state, '-cloud'),
  import: () => unpack.click(),
  'confirm-import': async () => {
    if (!pendingImport) return;
    await replaceDoc({ ...documentState, state: pendingImport });
    pendingImport = null;
    closeModal();
    render();
    scheduleSync(0);
    notify('Данные восстановлены');
  },
  'delete-profile': () => showModal('remove'),
  install: async () => { if (installPrompt) { await installPrompt.prompt(); installPrompt = null; showModal('settings'); } },
  'sign-in': () => { closeModal(); showAuth = true; register = false; authError = ''; render(); },
  'auth-mode': () => { register = !register; authError = ''; render(); },
  'local-mode': () => activate(null),
  'sync-now': async () => {
    if (conflict) showModal('conflict');
    else await synchronize();
    if (!conflict && syncLabel.startsWith('Для синхронизации')) actions['sign-in']();
  },
  logout: async () => {
    if (!navigator.onLine) return notify('Для безопасного выхода подключитесь к интернету.');
    await synchronize();
    if (conflict || !equal(state(), documentState.base ?? initialState(state().created))) {
      notify('Перед выходом завершите синхронизацию или скачайте резервную копию.');
      return;
    }
    await api('logout', {});
    await forgetProfile(scope);
    await remember(null);
    profile = null;
    scope = guest;
    documentState = { state: initialState(), base: null, revision: 0, generation: 0 };
    actions['sign-in']();
  },
  resolve: async ({ choice }) => {
    if (!conflict) return;
    const { remote, base } = conflict;
    const resolved = choice === 'local' ? mergeSnapshots(base, state(), remote.state).merged :
      mergeSnapshots(base, remote.state, state()).merged;
    if (!validate(resolved)) throw Error('Не удалось объединить версии; скачайте обе копии.');
    await replaceDoc({ ...documentState, state: resolved, revision: remote.revision, base: remote.state });
    conflict = null;
    closeModal();
    render();
    scheduleSync(0);
  }
};

document.addEventListener('click', event => {
  const target = event.target.closest('[data-action]');
  if (!target || target.disabled || target.dataset.action === 'noop') return;
  // Showing the file picker must occur within the browser's user activation.
  if (target.dataset.action === 'import') return actions.import();
  const action = actions[target.dataset.action];
  if (!action) return;
  const day = selected;
  const id = detailId;
  queue(() => action(target.dataset, day, id));
});
dialog.addEventListener('close', () => { if (!dialog.open) closeModal(); });
root.addEventListener('toggle', event => {
  if (event.target.dataset.remember === 'other') expanded = event.target.open;
}, true);
document.addEventListener('input', event => {
  const target = event.target;
  const { id, value } = target;
  if (id === 'ruleQuery') {
    ruleFilters.query = value;
    refreshRules();
  } else if (id === 'reviewQuery') {
    reviewQuery = value;
    refreshReview();
  } else if (id === 'situationQuery') {
    document.querySelector('#situationResults').innerHTML = situationResults(context(), value);
  } else if (id === 'journal' || id === 'entryNote') {
    const day = selected;
    const task = detailId;
    queue(async () => {
      await mutate(draft => id === 'journal' ? writeJournal(draft, day, value) : updateEntry(draft, day, task, { note: value }),
        { refresh: false, rewardFeedback: false });
      if (id === 'journal') target.parentElement?.querySelector('[data-save-status]')?.replaceChildren('Сохранено');
    });
  }
});
function parseSchedule(form, previous) {
  return {
    ...previous, mode: String(form.get('mode')), days: form.has('day') ? form.getAll('day').map(Number) : previous.days,
    every: Number(form.get('every') ?? previous.every), monthday: Number(form.get('monthday') ?? previous.monthday),
    quota: Number(form.get('quota') ?? previous.quota), target: Number(form.get('target') ?? previous.target),
    slots: form.has('slots') ? String(form.get('slots')).trim().split(/\s+/).filter(Boolean) : previous.slots
  };
}
document.addEventListener('change', event => {
  const target = event.target;
  const { id, value } = target;
  if (target.dataset.ruleFilter) {
    ruleFilters[target.dataset.ruleFilter] = value;
    refreshRules();
  } else if (id === 'reviewEmpty') {
    reviewEmpty = target.checked;
    refreshReview();
  } else if (id === 'from' || id === 'to') {
    if (!isDay(value) || value > dateKey()) return render();
    filters = { ...filters, [id]: value, period: 'custom' };
    if (filters.from > filters.to) filters[id === 'from' ? 'to' : 'from'] = value;
    if (Number(filters.to.slice(0, 4)) - Number(filters.from.slice(0, 4)) > 2) {
      filters.from = shiftDay(filters.to, -730);
      notify('Диапазон сокращён до двух лет.');
    }
    render();
  } else if (id === 'scheduleMode') {
    const form = new FormData(target.form);
    scheduleDraft = { id: detailId, date: form.get('from'), resume: form.get('resume'),
      values: parseSchedule(form, scheduleDraft?.values ?? scheduleAt(state(), detailId, dateKey())) };
    showModal('detail', true);
  } else if (target.dataset.timeIndex !== undefined) {
    const day = selected;
    const task = detailId;
    queue(() => mutate(draft => editTime(draft, day, task, Number(target.dataset.timeIndex), value)));
  } else if (target.dataset.shaocaPractice) {
    const day = selected;
    const { shaocaPractice, shaocaIndex } = target.dataset;
    queue(() => mutate(draft => markPracticeShaoca(draft, day, shaocaPractice, Number(shaocaIndex), value)));
  }
});
unpack.addEventListener('change', async () => {
  const file = unpack.files[0];
  unpack.value = '';
  if (!file) return;
  try {
    if (file.size > 4000000) throw Error('Файл превышает 4 МБ');
    pendingImport = readBackup(await file.text());
    showModal('import');
  } catch (error) {
    notify(error instanceof SyntaxError ? 'Файл не является резервным JSON' : error.message);
  }
});

const forms = {
  'local-profile': async form => {
    const name = form.get('name').trim().replace(/\s+/gu, ' ');
    if (!name || name.length > 40) return notify('Укажите имя до 40 символов.');
    await mutate(draft => { draft.settings.displayName = name; });
    closeModal();
  },
  auth: async form => {
    const result = await api(register ? 'register' : 'login', Object.fromEntries(form));
    if (result.error) throw Error(result.error);
    await activate(result.profile, { remote: result });
  },
  count: (form, day, id) => mutate(draft => changeCount(draft, day, id, Number(form.get('count')), form.get('time') ?? localTime())),
  event: async (form, day, id) => {
    editingEvent = null;
    if (!await mutate(draft => saveEvent(draft, day, id, {
      id: form.get('eventId'), status: form.get('status'), note: form.get('note'), time: form.get('time'),
      occasion: form.get('occasion')
    }))) notify('Проверьте время и статус события.');
  },
  schedule: async (form, day, id) => {
    const from = form.get('from');
    const today = dateKey();
    const resume = form.get('resume');
    const schedule = parseSchedule(form, scheduleDraft?.values ?? scheduleAt(state(), id, today));
    if (!isDay(from) || from < today || (resume && (!isDay(resume) || resume <= from)) ||
        (schedule.mode === 'weekly' && !form.has('day')) || schedule.slots.length > 24 ||
        !schedule.slots.every(isTime) || new Set(schedule.slots).size !== schedule.slots.length) {
      return notify('Проверьте даты, дни недели и время слотов.');
    }
    const restore = resume ? scheduleAt(state(), id, resume) : null;
    scheduleDraft = null;
    await mutate(draft => {
      changeSchedule(draft, id, schedule, from);
      if (restore) changeSchedule(draft, id, restore, resume);
    });
    notify('Расписание сохранено');
  },
  spiritual: async (form, day) => {
    const name = form.get('name').trim();
    await mutate(draft => {
      if (name) draft.spiritualDates[day] = name;
      else delete draft.spiritualDates[day];
    });
    closeModal();
  },
  quest: (form, day) => {
    const id = form.get('quest');
    const week = weekStart(day);
    if (week === weekStart(dateKey()) && Object.hasOwn(QUESTS, id)) {
      return mutate(draft => { draft.settings.quests[week] = id; });
    }
  },
  week: async (form, day) => {
    const note = form.get('note').trim();
    if (weekStart(day) > weekStart(dateKey())) return;
    if (note && !significant(note)) return notify('Добавьте содержательный текст.');
    await mutate(draft => {
      if (note) draft.reviews[weekStart(day)] = note;
      else delete draft.reviews[weekStart(day)];
    });
    closeModal();
  },
  core: form => mutate(draft => { draft.settings.core = [...form.keys()]; }),
  quick: form => {
    if ([...form.keys()].length > 8) return notify('Выберите до восьми вопросов.');
    return mutate(draft => { draft.settings.quick = [...form.keys()]; });
  },
  preferences: form => mutate(draft => {
    const enabled = form.has('enabled');
    draft.settings.animate = form.has('animate');
    draft.settings.rewards = form.has('rewards');
    const keys = ['morning', 'evening', 'quietStart', 'quietEnd'];
    if (keys.every(key => isTime(form.get(key)))) {
      draft.settings.reminders = { enabled, ...Object.fromEntries(keys.map(key => [key, form.get(key)])) };
    }
  }),
  remove: async form => {
    if (!form.has('confirm')) return;
    if (profile) await api('delete', { password: form.get('password') });
    await forgetProfile(scope);
    conflict = null;
    closeModal();
    if (profile) {
      await remember(null);
      profile = null;
      scope = guest;
      documentState = { state: initialState(), base: null, revision: 0, generation: 0 };
      actions['sign-in']();
    } else {
      await activate(null);
    }
    notify('Данные удалены');
  }
};
document.addEventListener('submit', event => {
  const name = event.target.dataset.form;
  if (!forms[name]) return;
  event.preventDefault();
  const data = new FormData(event.target);
  const day = selected;
  const task = detailId;
  const submitter = event.submitter;
  if (submitter) submitter.disabled = true;
  queue(async () => {
    try {
      await forms[name](data, day, task);
    } catch (error) {
      if (name === 'auth') {
        authError = error.message;
        const node = document.querySelector('#authError');
        if (node) node.textContent = authError;
      } else {
        throw error;
      }
    } finally {
      if (submitter?.isConnected) submitter.disabled = false;
    }
  });
});

window.addEventListener('beforeinstallprompt', event => { event.preventDefault(); installPrompt = event; });
window.addEventListener('online', () => scheduleSync(0));
window.addEventListener('offline', () => { if (profile) setSyncLabel('Офлайн · данные сохранены здесь'); });
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') scheduleSync(0);
});
setInterval(() => {
  const clock = digits(elapsedSeconds(state().timer));
  document.querySelectorAll('[data-timer]').forEach(node => { if (node.textContent !== clock) node.textContent = clock; });
  const now = dateKey();
  if (lastDay !== now && rendered && !showAuth) {
    if (selected === lastDay) { selected = now; month = monthStart(now); }
    lastDay = now;
    render();
  }
  checkReminder();
}, 1000);
setInterval(() => { if (document.visibilityState === 'visible') scheduleSync(0); }, 45000);

initialize().catch(error => {
  durable = false;
  setSyncLabel('Хранилище недоступно · данные не сохраняются');
  render();
  notify(error.message || 'Не удалось открыть хранилище');
});
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch(() => {
    if (!sessionStorage.getItem('put-offline-notice')) {
      sessionStorage.setItem('put-offline-notice', '1');
      notify('Автономный запуск пока недоступен.');
    }
  });
}
