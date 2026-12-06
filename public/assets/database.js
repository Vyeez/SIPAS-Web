import { NIM_PATTERN } from './identity.js';
import {
  createReport, updateReport, cancelReport, saveMaster, categoryNameKey, validateCategoryName,
  CUSTOM_CATEGORY, SUGGESTED_CATEGORIES, SUGGESTED_CATEGORY_PREFIX,
} from './model.js';

const names = { reports:'sipasReports', summaries:'sipasSummaries', publicReports:'sipasPublicReports', facilities:'sipasFacilities', categories:'sipasCategories', identities:'sipasIdentities', nimRequests:'sipasNimRequests' };
const SDK = 'https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js';

export async function connectDatabase(app, useEmulator = false) {
  const sdk = await import(SDK);
  const database = sdk.getFirestore(app);
  if (useEmulator && location.hostname === 'localhost') {
    sdk.connectFirestoreEmulator(database,'127.0.0.1',8080);
  }
  return databaseAccess(database,sdk);
}

export function databaseAccess(database,sdk) {
  const collection = kind => sdk.collection(database,names[kind]);
  const document = (kind,id) => sdk.doc(database,names[kind],id);
  const photoRef = (id,kind) => sdk.doc(database,names.reports,id,'photos',kind);
  const normalizeDate = time => time?.toDate instanceof Function ? time.toDate().toISOString() : time;
  function read(snapshot) {
    const data = snapshot.data({serverTimestamps:'estimate'});
    return {
      ...data, id:snapshot.id,
      ...('createdAt' in data ? {createdAt:normalizeDate(data.createdAt)} : {}),
      ...('history' in data ? {history:data.history.map(event => ({...event,at:normalizeDate(event.at)}))} : {}),
    };
  }

  async function categoryByName(transaction,name,knownCategories) {
    const key = categoryNameKey(name);
    const matches = knownCategories.filter(category => categoryNameKey(category.name)===key);
    const known = matches.find(category=>category.active) || matches[0];
    if (known) {
      const snapshot = await transaction.get(document('categories',known.id));
      if (snapshot.exists() && categoryNameKey(snapshot.data().name)===key) return snapshot;
    }
    const digest = await crypto.subtle.digest('SHA-256',new TextEncoder().encode(key));
    const base = 'kategori-' + Array.from(new Uint8Array(digest).slice(0,16),byte=>byte.toString(16).padStart(2,'0')).join('');
    // A slot can still be occupied by a category renamed from this name.
    for(let slot=0;;slot++){
      const ref = document('categories',slot ? base+'-'+slot : base);
      const snapshot = await transaction.get(ref);
      if (!snapshot.exists() || categoryNameKey(snapshot.data().name)===key) return snapshot;
    }
  }

  function projection(record) {
    return {categoryId:record.categoryId,status:record.status,createdAt:record.createdAt};
  }

  function writeReport(transaction,record,previous = null) {
    const {id,history,...data} = record;
    const report = {
      ...data, updatedAt:sdk.serverTimestamp(),
      createdAt:previous ? previous.createdAt : sdk.serverTimestamp(),
      history:[...(previous?.history || []),{...history.at(-1),at:new Date(history.at(-1).at)}],
    };
    transaction.set(document('reports',id),report);
    transaction.set(document('summaries',id),projection(report));
    transaction.set(document('publicReports',id),{
      ...projection(report),facilityId:report.facilityId,facilityName:report.facilityName,location:report.location,issueType:report.issueType || 'lainnya',
    });
  }

  return {
    async saveNimRequest(uid,nim) {
      if (!new RegExp('^'+NIM_PATTERN+'$').test(nim)) throw new Error('Masukkan NIM dengan 6–20 digit.');
      await sdk.setDoc(document('nimRequests',uid),{nim,updatedAt:sdk.serverTimestamp()});
    },
    async readIdentity(uid) {
      const snapshot = await sdk.getDocFromServer(document('identities',uid));
      return snapshot.data();
    },
    async saveIdentity(uid,identity) {
      await sdk.setDoc(document('identities',uid),{...identity,updatedAt:sdk.serverTimestamp()});
    },
    listen(session,update,onError) {
      const {role,uid} = session;
      const targets = {
        categories:collection('categories'), facilities:collection('facilities'),
        reports:role==='pimpinan' ? collection('summaries')
          : role==='mahasiswa' ? sdk.query(collection('reports'),sdk.where('reporterId','==',uid))
            : collection('reports'),
      };
      if (role === 'mahasiswa') targets.publicReports = sdk.query(collection('publicReports'),sdk.orderBy('createdAt','desc'));
      if (role === 'pimpinan') targets.ownReports = sdk.query(collection('reports'),sdk.where('reporterId','==',uid));
      const cache = {};
      const waiting = new Set(Object.keys(targets));
      const stop = Object.entries(targets).map(([key,ref]) => sdk.onSnapshot(ref,{includeMetadataChanges:true},snapshot => {
        if (waiting.has(key) && snapshot.metadata.fromCache) return;
        cache[key] = snapshot.docs.map(read);
        if (key==='reports' || key==='ownReports') cache[key].sort((a,b) => b.createdAt.localeCompare(a.createdAt));
        waiting.delete(key);
        if (!waiting.size) update({...cache});
      },onError));
      return () => stop.forEach(unsubscribe => unsubscribe());
    },
    async addReport(id, uid, fields, photo) {
      return sdk.runTransaction(database,async transaction => {
        const ticketDoc = await transaction.get(document('reports',id));
        if (ticketDoc.exists()) return read(ticketDoc);
        const facilityDoc = await transaction.get(document('facilities',fields.facilityId));
        if (!facilityDoc.exists()) throw new Error('Fasilitas tidak ditemukan.');
        const facility = read(facilityDoc);
        const categoryDoc = await transaction.get(document('categories',facility.categoryId));
        if (!categoryDoc.exists()) throw new Error('Kategori fasilitas tidak tersedia.');
        const report = createReport({ facilities:[facility],categories:[read(categoryDoc)],reports:[] },
          {...fields,id,reporterId:uid,photoId:'initial'});
        writeReport(transaction,report);
        transaction.set(photoRef(id,'initial'),{bytes:sdk.Bytes.fromUint8Array(photo)});
        return report;
      });
    },
    async updateReport(id, fields, photo) {
      await sdk.runTransaction(database,async transaction => {
        const snapshot = await transaction.get(document('reports',id));
        if (!snapshot.exists()) throw new Error('Tiket tidak ditemukan.');
        const report = read(snapshot);
        const reports = [report];
        if (fields.status === 'Duplikat' && fields.duplicateOf && fields.duplicateOf !== id) {
          const reference = await transaction.get(document('reports',fields.duplicateOf));
          if (reference.exists()) reports.push(read(reference));
        }
        const result = updateReport({reports},id,{...fields,photoId:photo ? 'result' : undefined});
        writeReport(transaction,result,snapshot.data());
        if (photo) transaction.set(photoRef(id,'result'),{bytes:sdk.Bytes.fromUint8Array(photo)});
      });
    },
    async cancel(id, uid) {
      await sdk.runTransaction(database,async transaction => {
        const snapshot = await transaction.get(document('reports',id));
        if (!snapshot.exists()) throw new Error('Tiket tidak ditemukan.');
        const report = read(snapshot);
        if (report.reporterId === uid && report.status === 'Dibatalkan') return;
        writeReport(transaction,cancelReport(report,uid),snapshot.data());
      });
    },
    async writeMaster(kind,id,fields,knownCategories=[]) {
      await sdk.runTransaction(database,async transaction => {
        let ref = id ? document(kind,id) : sdk.doc(collection(kind));
        const snapshot = id ? await transaction.get(ref) : null;
        const examples = {categories:[],facilities:[]};
        let newCategory;
        let valuesToSave = fields;
        if (snapshot?.exists()) examples[kind].push(read(snapshot));
        if (kind==='facilities' && fields.categoryId) {
          const selection = fields.categoryId;
          const preset = selection.startsWith(SUGGESTED_CATEGORY_PREFIX);
          const name = preset ? selection.slice(SUGGESTED_CATEGORY_PREFIX.length) : fields.categoryName;
          if (preset && !SUGGESTED_CATEGORIES.includes(name)) throw new Error('Pilih kategori yang tersedia.');
          if (preset || selection===CUSTOM_CATEGORY) {
            const cleanName = validateCategoryName(name);
            const category = await categoryByName(transaction,cleanName,knownCategories);
            if (category.exists()) {
              examples.categories.push(read(category));
            } else {
              newCategory = {ref:category.ref,data:{name:cleanName,active:true}};
              examples.categories.push({...newCategory.data,id:category.id});
            }
            valuesToSave = {...fields,categoryId:category.id};
          } else {
            const category = await transaction.get(document('categories',selection));
            if (category.exists()) examples.categories.push(read(category));
          }
        } else if (kind==='categories' && !id) {
          const category = await categoryByName(transaction,validateCategoryName(fields.name),knownCategories);
          if (category.exists()) throw new Error('Kategori dengan nama ini sudah tersedia.');
          ref = category.ref;
        }
        const result = saveMaster(examples,kind,id,valuesToSave,() => ref.id);
        const {id:unusedId,...values} = result;
        if (newCategory) transaction.set(newCategory.ref,newCategory.data);
        transaction.set(ref,values);
      });
    },
    async photo(id,kind) {
      const snapshot = await sdk.getDocFromServer(photoRef(id,kind));
      if (!snapshot.exists()) return null;
      return new Blob([snapshot.data().bytes.toUint8Array()],{type:'image/jpeg'});
    },
  };
}
