import catalog from './catalog.json' with { type: 'json' };

export const GROUPS = catalog.groups;
export const DIRECTIONS = catalog.directions;
export const SOURCE_URL = catalog.source;
export const MODES = {
  daily: 'Каждый день', weekly: 'Дни недели', interval: 'Каждые N дней',
  monthly: 'Число месяца', quotaWeek: 'Несколько раз за неделю',
  quotaMonth: 'Несколько раз за месяц', event: 'По ситуации',
  reflection: 'Самоанализ', flexible: 'Без срока', off: 'Отключено',
  linked: 'Связанные отметки', reference: 'Справочное'
};
export const PLAN_MODES = ['daily', 'weekly', 'interval', 'monthly', 'quotaWeek', 'quotaMonth'];
export const LABELS = {
  done: 'Выполнено', partial: 'Частично', missed: 'Не выполнено',
  na: 'Не применимо', empty: 'Не отмечено', unscheduled: 'Вне плана',
  off: 'Отключено', reference: 'Справочное'
};
export const REVIEW_LABELS = {
  done: 'Соблюдала', partial: 'Частично', missed: 'Не соблюдала',
  na: 'Не было ситуации', empty: 'Не отмечено'
};
export const CORE = ['p16.14', 'sadhana', 'asanas', 'p14.9', 'svadhyaya', 'kirtan', 'kaoshiki', 'duties'];
export const QUICK = ['yn.1', 'yn.2', 'sh.5', 'sh.6', 'sh.15', 'yn.7', 'p16.10'];
export const SERVICE = ['bhuta', 'seva_physical', 'seva_protect', 'seva_intellectual', 'seva_material', 'w.30'];
export const TEXT_LIMIT = 20000;

// These source rules overlap semantically but describe different observations.
const separate = {
  'soc.15': 'reflection', 'p14.1': 'reflection', 'p14.7': 'reflection',
  'w.2': 'reflection', 'w.6': 'reflection', 'w.10': 'event', 'w.11': 'reflection',
  'w.16': 'reflection', 'w.19': 'event', 'w.24': 'reflection', 'w.27': 'reflection',
  clean_clothes: 'daily'
};
const additionalRelated = {
  'p16.1': ['w.19'], 'p16.7': ['p16.8', 'soc.30', 'soc.36'],
  'yn.6': ['clean_clothes', 'clean_bed', 'clean_space'], 'sh.3': ['sh.5', 'w.11'], 'soc.6': ['p14.7'], 'w.29': ['seva_material']
};
const aliases = new Set(['p14.14', 'w.14', 'w.25', 'w.35', 'yn.9', 'pitri']);
const titles = { 'p16.14': 'Клятвы', 'w.10': 'Реакция на ошибку' };
function prepare(rule) {
  const links = separate[rule.id] ? [] : rule.id === 'yn.6' ? ['clean_body', 'clean_mind'] : rule.links;
  const mode = separate[rule.id] ?? (rule.id === 'p16.7' ? 'reference' : rule.id === 'w.36' ? 'linked' : rule.mode);
  return {
    ...rule, label: titles[rule.id] ?? rule.title, mode, links, unit: rule.unit ?? 'times',
    relationship: rule.id === 'w.36' ? 'journal' : rule.id === 'w.3' ? 'timing' : aliases.has(rule.id) ? 'same_action' : 'component',
    related: [...(separate[rule.id] ? rule.links : []), ...(additionalRelated[rule.id] ?? [])]
  };
}
export const RULES = catalog.rules.map(prepare);
export const SUBTASKS = catalog.subtasks.map(prepare);
export const TASKS = [...RULES, ...SUBTASKS];
export const BY_ID = Object.freeze(Object.assign(Object.create(null), Object.fromEntries(TASKS.map(task => [task.id, task]))));
export const RECORDABLE = TASKS.filter(task => !['linked', 'reference'].includes(task.mode));
export function canonicalLeaves(id) {
  const task = BY_ID[id];
  if (!task || task.mode === 'reference' || task.relationship === 'journal') return [];
  return task.mode === 'linked' ? [...new Set(task.links.flatMap(canonicalLeaves))] : [id];
}

export const QUESTS = {
  reflection: { name: 'Пять вечеров самоанализа', description: 'Завершить день 5 раз за неделю', goal: 5 },
  study: { name: 'Неделя философии', description: 'Выполнить план по свадхьяе', goal: 1 },
  review: { name: 'Взгляд на неделю', description: 'Записать недельный итог', goal: 1 }
};
export const POINTS = { task: 5, day: 10, review: 20, quest: 30, levelSize: 100, maxLevel: 100 };
