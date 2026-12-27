import { initialState } from './model.js';
import { readBackup, validate } from './backup.js';

const name = 'put.journal.v2';
const legacyKey = 'put.discipline.v1';
export const guest = 'local';
const fresh = () => ({ state: initialState(), base: null, revision: 0, generation: 0 });
let database;
function db() {
  database ??= new Promise((resolve, reject) => {
    const request = indexedDB.open(name, 1);
    request.onupgradeneeded = () => request.result.createObjectStore('records');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  return database;
}
async function trans(mode, operation) {
  const instance = await db();
  return new Promise((resolve, reject) => {
    const tx = instance.transaction('records', mode);
    const store = tx.objectStore('records');
    let result;
    tx.oncomplete = () => resolve(result);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error ?? Error('Запись прервана'));
    operation(store, value => { result = value; });
  });
}
const get = key => trans('readonly', (store, set) => { store.get(key).onsuccess = event => set(event.target.result); });
export const lastProfile = () => get('active');
export const remember = profile => trans('readwrite', store => store.put(profile, 'active'));
export const forgetProfile = id => trans('readwrite', store => store.delete('profile:' + id));
export async function loadProfile(id) {
  const result = await get('profile:' + id);
  if (result) {
    if (!validate(result.state)) throw Error('Сохранённые данные повреждены');
    return result;
  }
  if (id === guest) {
    const legacy = localStorage.getItem(legacyKey);
    if (legacy) {
      const converted = { ...fresh(), state: readBackup(legacy) };
      const saved = await saveProfile(id, converted);
      localStorage.removeItem(legacyKey);
      return saved;
    }
  }
  return fresh();
}
export async function saveProfile(id, next) {
  const key = 'profile:' + id;
  const result = await trans('readwrite', (store, set) => {
    store.get(key).onsuccess = event => {
      const generation = event.target.result?.generation ?? 0;
      if (generation !== next.generation) return set(null);
      const saved = { ...next, generation: generation + 1 };
      store.put(saved, key);
      set(saved);
    };
  });
  if (!result) throw Error('Дневник изменён в другой вкладке. Обновите страницу и повторите изменение.');
  return result;
}
