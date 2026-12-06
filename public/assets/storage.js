import { demoData } from './model.js';

const STATE_KEY = 'sipas-demo-data-v1';
const PHOTO_DB = 'sipas-demo-photo-v1';

export function readData() {
  try {
    const saved = localStorage.getItem(STATE_KEY);
    if (!saved) return demoData();
    const data = JSON.parse(saved);
    if (!Number.isInteger(data?.nextTicket) || ['reports','accounts','categories','facilities'].some(key => !Array.isArray(data[key]))) {
      throw new Error('Isi data tidak valid.');
    }
    return data;
  } catch {
    throw new Error('Data demo di browser tidak dapat dibaca.');
  }
}

export function changeData(update) {
  const commit = () => {
    const data = readData();
    const result = update(data);
    try {
      localStorage.setItem(STATE_KEY, JSON.stringify(data));
    } catch {
      throw new Error('Perubahan gagal disimpan. Periksa izin dan ruang penyimpanan browser.');
    }
    return result;
  };
  return navigator.locks ? navigator.locks.request(STATE_KEY, commit) : Promise.resolve().then(commit);
}

export function onStorageChange(handler) {
  window.addEventListener('storage', event => {
    if (event.key === STATE_KEY) handler();
  });
}

function openPhotos() {
  return new Promise((resolve,reject) => {
    const request = indexedDB.open(PHOTO_DB, 1);
    request.onupgradeneeded = () => request.result.createObjectStore('photos');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(new Error('Penyimpanan foto tidak tersedia di browser ini.'));
    request.onblocked = () => reject(new Error('Tutup tab SIPAS lain sebelum menyimpan foto.'));
  });
}

async function photoOperation(mode, perform) {
  const database = await openPhotos();
  try {
    return await new Promise((resolve,reject) => {
      const transaction = database.transaction('photos',mode);
      const request = perform(transaction.objectStore('photos'));
      transaction.oncomplete = () => resolve(request.result);
      transaction.onabort = () => reject(new Error('Foto gagal diproses. Periksa ruang penyimpanan browser.'));
    });
  } finally {
    database.close();
  }
}

export function putPhoto(key,file) { return photoOperation('readwrite',store => store.put(file,key)); }
export function getPhoto(key) { return photoOperation('readonly',store => store.get(key)); }
export function deletePhoto(key) { return photoOperation('readwrite',store => store.delete(key)); }
