import { ROLES, availableFacilities, CUSTOM_CATEGORY, validatePhoto } from './model.js';
import { connectDatabase } from './database.js';
import { encodePhoto } from './photo.js';
import { ROOTS, route, escape, shell, studentView, staffView, adminView, recapView, missing, relatedReports, memberReportView, publicResultsHtml, staffResultsHtml } from './views.js';
import { connectAuth, resolveFirebaseConfig } from './auth.js';
import { authErrorMessage } from './auth-policy.js';
import { accountLinkView, authView, linkGoogleButton } from './auth-view.js';
import { identityView } from './identity-view.js';
import { identityFromFields, NIM_PATTERN } from './identity.js';
import { installAbout } from './about.js';

const app = document.querySelector('#app');
const announcement = document.querySelector('#announcement');
const filters = { mahasiswa:{}, sarpras:{}, admin:{}, pimpinan:{} };
const objectUrls = new Set();
const draftIds = new WeakMap();
const pages = {
  mahasiswa: ['beranda','umum','riwayat','lapor','tiket','terkirim','notifikasi'],
  sarpras: ['antrean','tiket','notifikasi','lapor','riwayat','terkirim'],
  admin: ['fasilitas','kategori','akun','laporan','tiket','lapor','riwayat','terkirim'],
  pimpinan: ['rekap','lapor','riwayat','terkirim','tiket'],
};
let userRole = null;
let session = {state:'loading'};
let auth;
let database;
let databaseConnection;
let identityState = 'idle';
let identityMessage = '';
let identityReturnRoute;
const identityRoute = route('identitas');
const linkRoute = route('tautkan-akun');
let syncedData;
let dataError = '';
let unsubscribe;
let syncGeneration = 0;
let authBusy = false;
let authEmail = '';
let authIdentifier = '';
let authMessage = '';
let authLevel = 'error';
let toastTimer;
let renderedView;

function navigate(url) {
  if (location.hash === url) render(true);
  else location.hash = url;
}

function currentRoute() {
  try { return location.hash.startsWith('#/') ? location.hash.slice(2).split('/').map(decodeURIComponent) : []; }
  catch { return []; }
}

function clearObjectUrls() {
  for (const url of objectUrls) URL.revokeObjectURL(url);
  objectUrls.clear();
}

async function loadEvidence() {
  for (const img of app.querySelectorAll('img[data-photo]')) {
    try {
      const file = await database.photo(img.dataset.ticket,img.dataset.photo);
      if (!file) throw new Error('Foto tidak tersedia.');
      if (!img.isConnected) continue;
      const url = URL.createObjectURL(file);
      objectUrls.add(url);
      img.src = url;
    } catch {
      if (!img.isConnected) continue;
      const message = document.createElement('p');
      message.className = 'muted';
      message.textContent = img.alt + ' belum dapat dimuat. Buka kembali tiket untuk mencoba lagi.';
      img.closest('figure').replaceWith(message);
    }
  }
}

function contentFor(data, role, page, part) {
  if (!pages[role].includes(page)) return missing(ROOTS[role]);
  if (role === 'mahasiswa') {
    const content = studentView(data,page,part,session.uid,filters.mahasiswa);
    if (page!=='beranda') return content;
    if (session.nimVerified) return content+`<div class="panel"><a class="button secondary" href="${linkRoute}">Tautkan metode masuk</a></div>`;
    return session.canLinkGoogle ? content+`<div class="panel">${linkGoogleButton}</div>` : content;
  }
  if (['lapor','riwayat','terkirim'].includes(page) || (role==='pimpinan' && page==='tiket')) {
    return memberReportView(data,role,page,part,session.uid);
  }
  if (role === 'sarpras') return staffView(data,page,part,filters.sarpras);
  if (role === 'admin') return ['laporan','tiket'].includes(page)
    ? staffView(data,page,part,filters.admin,'admin') : adminView(data,page,part);
  return recapView(data,filters.pimpinan);
}

function render(focus = false) {
  clearObjectUrls();
  const [role,page,part] = currentRoute();
  let view;
  if (!userRole) {
    const mode = role==='daftar' && page==='nim' ? 'daftar-nim'
      : role==='nim' ? 'masuk' : ['daftar','reset','masuk'].includes(role) ? role : 'home';
    view = ['account',mode,session.state];
    document.title = 'Akun SIPAS | Polimedia';
    app.innerHTML = authView({state:session.state,mode,uid:session.uid,email:session.email || authEmail,identifier:authIdentifier || authEmail,
      canLinkGoogle:session.canLinkGoogle,message:authMessage,level:authLevel});
  } else if (session.nimVerified && (identityState==='link' || location.hash===linkRoute)) {
    if (location.hash!==linkRoute) { navigate(linkRoute); return; }
    document.title = 'Tautkan metode masuk | SIPAS Polimedia';
    view = ['account-link'];
    app.innerHTML = accountLinkView(session,authMessage,authLevel);
  } else if (identityState !== 'complete') {
    if (identityState !== 'loading' && location.hash !== identityRoute) {
      navigate(identityRoute);
      return;
    }
    document.title = 'Identitas akun | SIPAS Polimedia';
    view = ['identity',userRole,identityState];
    app.innerHTML = identityView({state:identityState,role:userRole,message:identityMessage});
  } else {
    if (role !== userRole) {
      navigate(role === 'identitas' ? identityReturnRoute : ROOTS[userRole]);
      return;
    }
    document.title = ROLES[role] + ' | SIPAS Polimedia';
    view = [role,page,part];
    if (dataError) {
      app.innerHTML = shell(role,page,`<section class="panel"><h1>Data SIPAS gagal dimuat</h1><p>${escape(dataError)}</p>
        <button type="button" class="button secondary" data-retry>Coba lagi</button></section>`);
    } else if (!syncedData) {
      app.innerHTML = shell(role,page,'<section class="panel loading-panel" role="status"><div class="loading-bar" aria-hidden="true"></div><h1>Memuat laporan SIPAS</h1><p>Sedang menghubungkan ke database kampus.</p></section>');
    } else app.innerHTML = shell(role,page,contentFor(syncedData,role,page,part));
  }
  const viewKey = JSON.stringify(view);
  if (viewKey !== renderedView) {
    renderedView = viewKey;
    app.querySelector('.auth-content, .content')?.classList.add('page-enter');
  }
  void loadEvidence();
  if (focus) {
    window.scrollTo(0,0);
    app.querySelector('#konten')?.focus({ preventScroll:true });
  }
}

function toast(message) {
  clearTimeout(toastTimer);
  announcement.textContent = message;
  announcement.classList.add('visible');
  toastTimer = setTimeout(() => announcement.classList.remove('visible'), 4000);
}

function showFormError(form,message,canRetry = false) {
  const error = form.querySelector('.form-error');
  if (!error) return toast(message);
  const textNode = error.querySelector('[data-error-text]') || error;
  textNode.textContent = message;
  const retry = error.querySelector('[data-retry-submit]');
  if (retry) retry.hidden = !canRetry;
  error.hidden = false;
  error.focus();
}

function setFieldError(control, message) {
  if (!control) return;
  const id = control.id || control.name;
  const err = control.form?.querySelector('#' + CSS.escape(id + '-error'));
  control.setAttribute('aria-invalid', 'true');
  if (err) {
    err.textContent = message;
    err.hidden = false;
  }
}

function clearFieldError(control) {
  if (!control) return;
  control.removeAttribute('aria-invalid');
  const id = control.id || control.name;
  const err = control.form?.querySelector('#' + CSS.escape(id + '-error'));
  if (err) {
    err.textContent = '';
    err.hidden = true;
  }
}

function formatBytes(bytes) {
  if (bytes < 1024) return bytes + ' B';
  if (bytes < 1024 * 1024) return Math.round(bytes / 1024) + ' KB';
  return (bytes / (1024 * 1024)).toFixed(1).replace('.', ',') + ' MB';
}

function updatePhotoPreview(input) {
  const wrap = input?.closest('[data-upload]');
  if (!wrap) return;
  const emptyBox = wrap.querySelector('.upload-empty');
  const previewBox = wrap.querySelector('[data-upload-preview]');
  const img = wrap.querySelector('[data-upload-img]');
  const nameEl = wrap.querySelector('[data-upload-name]');
  const sizeEl = wrap.querySelector('[data-upload-size]');
  if (img?.dataset.previewUrl) {
    URL.revokeObjectURL(img.dataset.previewUrl);
    objectUrls.delete(img.dataset.previewUrl);
    delete img.dataset.previewUrl;
  }
  const file = input.files?.[0];
  clearFieldError(input);
  if (!file) {
    img.removeAttribute('src');
    previewBox.hidden = true;
    emptyBox.hidden = false;
    return;
  }
  try {
    validatePhoto(file);
  } catch (error) {
    input.value = '';
    img.removeAttribute('src');
    previewBox.hidden = true;
    emptyBox.hidden = false;
    setFieldError(input, error.message);
    return;
  }
  const url = URL.createObjectURL(file);
  objectUrls.add(url);
  img.dataset.previewUrl = url;
  img.src = url;
  nameEl.textContent = file.name;
  sizeEl.textContent = formatBytes(file.size);
  emptyBox.hidden = true;
  previewBox.hidden = false;
}

function validateReportForm(form) {
  const checks = [
    ['building', 'Pilih gedung lokasi fasilitas.'],
    ['floor', 'Pilih lantai lokasi fasilitas.'],
    ['room', 'Pilih ruang atau area fasilitas.'],
    ['facilityId', 'Pilih fasilitas yang mengalami gangguan.'],
    ['issueType', 'Pilih jenis gangguan fasilitas.'],
    ['description', 'Isi deskripsi kerusakan fasilitas.', v => v.trim().length > 0 && v.trim().length <= 600],
    ['impact', 'Pilih dampak gangguan pada fasilitas.'],
  ];
  if (form.elements.recordMode?.value === 'selesai') {
    checks.push(['repairNote', 'Isi catatan tindakan perbaikan yang sudah dilakukan.', v => v.trim().length > 0 && v.trim().length <= 600]);
  }
  let firstInvalid = null;
  for (const [name, msg, validFn] of checks) {
    const control = form.elements[name];
    if (!control || control.disabled) continue;
    const val = control.value ?? '';
    const ok = validFn ? validFn(val) : Boolean(String(val).trim());
    if (!ok) {
      setFieldError(control, msg);
      firstInvalid ||= control;
    } else {
      clearFieldError(control);
    }
  }
  const photoInput = form.elements.photo;
  if (photoInput) {
    try {
      validatePhoto(photoInput.files?.[0]);
      clearFieldError(photoInput);
    } catch (error) {
      setFieldError(photoInput, error.message);
      firstInvalid ||= photoInput;
    }
  }
  if (firstInvalid) {
    firstInvalid.focus();
    return false;
  }
  return true;
}

const locationOrder = ['building','floor','room','facilityId'];
const placeLabel = { floor:'Pilih lantai', room:'Pilih ruang atau area', facilityId:'Pilih fasilitas' };

function refreshLocations(form,changedName) {
  const position = locationOrder.indexOf(changedName);
  if (position === -1 || position === locationOrder.length-1) return;
  const facilities = availableFacilities(syncedData);
  for (const [index,name] of locationOrder.entries()) {
    if (index <= position) continue;
    const control = form.elements[name];
    const filters = locationOrder.slice(0,index).map(key => [key,form.elements[key].value]);
    const matches = filters.every(([,value]) => value) ?
      facilities.filter(row => filters.every(([field,value]) => row[field] === value)) : [];
    const options = name === 'facilityId'
      ? matches.map(row => [row.id,row.name])
      : [...new Set(matches.map(row => row[name]))].map(value => [value,value]);
    control.replaceChildren(new Option(placeLabel[name],''),...options.map(([value,label]) => new Option(label,value)));
    control.disabled = !options.length;
  }
}

function refreshRelated(form) {
  const area = form?.querySelector('[data-related]');
  if (!area) return;
  const facilityId = form.elements.facilityId.value;
  area.innerHTML = facilityId ? relatedReports(syncedData?.publicReports || [],facilityId) : '';
  area.hidden = !area.innerHTML;
}

function refreshStatusFields(form) {
  const status = form.elements.status.value;
  for (const group of form.querySelectorAll('[data-status-field]')) {
    const active = group.dataset.statusField === status;
    group.hidden = !active;
    for (const control of group.querySelectorAll('select,input')) {
      control.disabled = !active;
      control.required = active;
    }
  }
}

async function submitReport(form,fields) {
  if (!userRole || identityState !== 'complete') throw new Error('Masuk dan lengkapi identitas untuk membuat laporan.');
  const {uid:reporterId,role} = session;
  if (role==='mahasiswa' && fields.recordMode==='selesai') throw new Error('Mahasiswa dapat membuat laporan kerusakan.');
  if (!draftIds.has(form)) draftIds.set(form,'SIPAS-'+crypto.randomUUID().replaceAll('-','').slice(0,12).toUpperCase());
  const picture = await encodePhoto(fields.photo);
  if (userRole !== role || session.uid !== reporterId) throw new Error('Sesi berubah. Buka ulang formulir laporan.');
  const report = await database.addReport(draftIds.get(form),reporterId,fields,picture);
  if (userRole !== role || session.uid !== reporterId) return;
  const rows = role==='pimpinan' ? syncedData?.ownReports : syncedData?.reports;
  if (rows && !rows.some(item => item.id === report.id)) rows.unshift(report);
  const done = report.status==='Selesai';
  toast(done?'Perbaikan tercatat.':'Laporan terkirim.');
  navigate(route(role,'terkirim',report.id));
}

async function submitUpdate(form,fields) {
  if (userRole !== 'sarpras') throw new Error('Pilih peran Sarpras untuk memperbarui tiket.');
  const ticket = form.dataset.ticket;
  const actor = session.uid;
  const picture = fields.status === 'Selesai' ? await encodePhoto(fields.resultPhoto) : null;
  if (userRole !== 'sarpras' || session.uid !== actor) throw new Error('Sesi berubah. Buka kembali tiket sebelum menyimpan.');
  await database.updateReport(ticket,fields,picture);
  if (session.uid !== actor) return;
  render();
  toast('Pembaruan tiket disimpan.');
  app.querySelector('#konten')?.focus({ preventScroll:true });
}

async function submitMaster(form,fields) {
  if (userRole !== 'admin') throw new Error('Pilih peran Admin untuk mengelola data utama.');
  const actor = session.uid;
  await database.writeMaster(form.dataset.kind,form.dataset.id,fields,syncedData.categories);
  if (session.uid !== actor) return;
  toast('Perubahan data disimpan.');
  navigate(route('admin',form.dataset.key));
}

async function submitCancel(form) {
  if (userRole !== 'mahasiswa') throw new Error('Hanya pelapor yang dapat membatalkan laporan.');
  const uid = session.uid;
  await database.cancel(form.dataset.ticket,uid);
  if (session.uid !== uid) return;
  toast('Laporan dibatalkan dan tetap tersimpan di riwayat.');
  render(true);
}

async function submitIdentity(fields) {
  if (identityState !== 'required') return;
  const generation = syncGeneration;
  const identity = identityFromFields(userRole,fields);
  try {
    await database.saveIdentity(session.uid,identity);
  } catch (error) {
    if (generation !== syncGeneration) return;
    throw new Error(error.code === 'permission-denied'
      ? 'Identitas belum tersimpan. Masuk ulang atau hubungi pengelola SIPAS.'
      : 'Identitas belum tersimpan. Periksa koneksi dan coba lagi.');
  }
  if (generation !== syncGeneration) return;
  identityState = 'complete';
  startSync();
  toast('Identitas tersimpan.');
}

function applyFiltersInPlace(fields) {
  const results = app.querySelector('[data-filter-results]');
  if (!results || !syncedData) return false;
  const [, page, part] = currentRoute();
  if (userRole === 'mahasiswa' && page === 'umum') {
    results.innerHTML = publicResultsHtml(syncedData, fields, part);
    return true;
  }
  if ((userRole === 'sarpras' && page === 'antrean') || (userRole === 'admin' && page === 'laporan')) {
    results.innerHTML = staffResultsHtml(syncedData, fields, userRole);
    return true;
  }
  return false;
}

function submitFilters(fields) {
  if (!Object.hasOwn(filters,userRole)) return;
  if (fields.from && fields.to && fields.to < fields.from) {
    toast('Tanggal akhir harus sama dengan atau setelah tanggal awal.');
    return;
  }
  filters[userRole] = fields;
  if (applyFiltersInPlace(fields)) return;
  render();
  app.querySelector('#konten')?.focus({ preventScroll:true });
}

app.addEventListener('click',event => {
  const button = event.target.closest('button');
  if (!button) return;
  if (button.dataset.passwordToggle) {
    const input = document.getElementById(button.getAttribute('aria-controls'));
    if (!input) return;
    const show = input.type === 'password';
    input.type = show ? 'text' : 'password';
    button.setAttribute('aria-label',(show?'Sembunyikan ':'Tampilkan ')+button.dataset.passwordToggle);
    button.querySelector('[data-password-hidden]').hidden = show;
    button.querySelector('[data-password-visible]').hidden = !show;
  } else if (button.dataset.authAction) {
    const status = button.dataset.authAction;
    if (status === 'retry') {
      if (auth) void performAuth(button,() => auth.refresh());
      else void initAuthentication();
    } else if (status === 'google') {
      void performAuth(button,() => auth.google());
    } else if (status === 'link-google') {
      void performAuth(button,async () => {
        if (await auth.linkGoogle()) showAuthMessage('Akun Google berhasil ditautkan.','info');
      });
    } else if (status === 'continue-link' && session.nimVerified) {
      authMessage = '';
      navigate(identityReturnRoute || ROOTS.mahasiswa);
      if (identityState!=='complete') void loadIdentity(true);
    } else if (status === 'refresh') {
      const checkingEmailLink = location.hash===linkRoute;
      void performAuth(button,async () => {
        await auth.refresh();
        if (session.state === 'verify') showAuthMessage('Email belum terverifikasi. Buka tautan di kotak masuk, lalu coba lagi.','info');
        if (session.state === 'pending') showAuthMessage('Akses belum disetujui. Hubungi pengelola SIPAS kampus.','info');
        if (session.state === 'pending-nim') showAuthMessage('Pengelola belum memverifikasi NIM pendaftaranmu.','info');
        if (checkingEmailLink && location.hash===linkRoute && session.nimVerified) showAuthMessage(session.canLinkEmail
          ? 'Email belum tertaut. Buka tautan verifikasi yang dikirim ke emailmu.'
          : 'Email berhasil ditautkan.','info');
      });
    } else if (status === 'resend') {
      void performAuth(button,async () => {
        await auth.resend();
        showAuthMessage('Email verifikasi sudah dikirim kembali.','info');
      });
    } else if (status === 'logout') {
      void performAuth(button,logout);
    }
  } else if (button.hasAttribute('data-logout')) {
    void performAuth(button,logout);
  } else if (button.hasAttribute('data-print')) {
    window.print();
  } else if (button.hasAttribute('data-clear') && Object.hasOwn(filters,userRole)) {
    filters[userRole] = {};
    if (userRole === 'mahasiswa' && currentRoute()[2]) {
      navigate(route('mahasiswa','umum'));
      return;
    }
    const filterForm = app.querySelector('[data-form="filters"]');
    if (filterForm && applyFiltersInPlace({})) {
      const fromResults = Boolean(button.closest('[data-filter-results]'));
      filterForm.reset();
      for (const el of filterForm.elements) {
        if (el.tagName === 'INPUT') el.value = '';
        if (el.tagName === 'SELECT') el.value = '';
      }
      if (fromResults) filterForm.querySelector('[name="query"]')?.focus();
      return;
    }
    render();
    app.querySelector('#konten')?.focus({ preventScroll:true });
  } else if (button.dataset.photoReplace) {
    const input = document.getElementById(button.dataset.photoReplace);
    input?.click();
  } else if (button.dataset.photoRemove) {
    const input = document.getElementById(button.dataset.photoRemove);
    if (input) {
      input.value = '';
      updatePhotoPreview(input);
      input.focus();
    }
  } else if (button.dataset.copyTicket) {
    const ticketId = button.dataset.copyTicket;
    const done = () => {
      const prev = button.textContent;
      button.textContent = 'Nomor disalin';
      toast('Nomor tiket ' + ticketId + ' disalin.');
      setTimeout(() => { if (button.isConnected) button.textContent = prev; }, 2000);
    };
    if (navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(ticketId).then(done, () => toast('Salin manual nomor tiket: ' + ticketId));
    } else {
      toast('Salin manual nomor tiket: ' + ticketId);
    }
  } else if (button.hasAttribute('data-retry-submit')) {
    button.closest('form')?.requestSubmit();
  } else if (button.hasAttribute('data-retry')) {
    startSync();
  } else if (button.hasAttribute('data-retry-identity')) {
    void loadIdentity(true);
  } else if (button.hasAttribute('data-keep-report')) {
    const confirmation = button.closest('details');
    confirmation.open = false;
    confirmation.querySelector('summary').focus();
  }
});

app.addEventListener('input',event => {
  const control = event.target;
  if (control.form?.dataset.form === 'report') clearFieldError(control);
});

app.addEventListener('change',event => {
  const { form,name,type } = event.target;
  if (!form) return;
  if (type === 'file') updatePhotoPreview(event.target);
  if (form.dataset.form === 'filters' && event.target.tagName === 'SELECT') {
    submitFilters(Object.fromEntries(new FormData(form)));
    return;
  }
  if (form.dataset.form === 'report') {
    clearFieldError(event.target);
    try { refreshLocations(form,name); refreshRelated(form); }
    catch (error) { showFormError(form,error.message); }
    if (name==='recordMode') {
      const complete = event.target.value==='selesai';
      const note = form.elements.repairNote;
      note.closest('[data-repair-note]').hidden = !complete;
      note.disabled = !complete;
      note.required = complete;
      form.querySelector('label[for="photo"]').textContent = complete?'Foto hasil perbaikan':'Foto pengaduan';
      form.querySelector('button[type="submit"]').textContent = complete?'Simpan catatan perbaikan':'Kirim laporan';
    }
  }
  if (form.dataset.form === 'update-report' && name === 'status') refreshStatusFields(form);
  if (form.dataset.kind === 'facilities' && name === 'categoryId') {
    const custom = event.target.value === CUSTOM_CATEGORY;
    const field = form.elements.categoryName;
    field.closest('[data-custom-category]').hidden = !custom;
    field.disabled = !custom;
    field.required = custom;
  }
});

app.addEventListener('submit',async event => {
  const form = event.target;
  if (form.dataset.authForm) {
    event.preventDefault();
    const fields = Object.fromEntries(new FormData(form));
    if (fields.email) authEmail = fields.email.trim();
    const button = form.querySelector('button[type="submit"]');
    void performAuth(button,async () => {
      const mode = form.dataset.authForm;
      if (mode === 'daftar' || mode === 'daftar-nim') {
        if (fields.password !== fields.confirmation) throw new Error('Ulangi kata sandi yang sama.');
        const nim = fields.nim?.trim();
        if (mode==='daftar-nim' && !new RegExp('^'+NIM_PATTERN+'$').test(nim)) throw new Error('Masukkan NIM dengan 6–20 digit.');
        if (mode==='daftar-nim') {
          await auth.registerNim(fields.password,uid=>saveNimRequest(uid,nim));
          showAuthMessage('Pendaftaran NIM tersimpan untuk diverifikasi pengelola.','info');
        } else {
          await auth.register(authEmail,fields.password);
          if (session.state==='verify') showAuthMessage('Email verifikasi sudah dikirim.','info');
        }
      } else if (mode==='tautkan-email') {
        await auth.linkEmail(fields.email.trim(),fields.password);
        form.reset();
        showAuthMessage('Tautan verifikasi dikirim. Buka dari kotak masuk, lalu tekan Periksa tautan email.','info');
      } else if (mode === 'simpan-nim') {
        await saveNimRequest(session.uid,fields.nim.trim());
        showAuthMessage('NIM tersimpan untuk diperiksa pengelola SIPAS.','info');
      } else if (mode === 'reset') {
        await auth.reset(authEmail);
        showAuthMessage('Jika akun terdaftar, tautan reset akan dikirim ke email tersebut.','info');
      } else {
        const identifier = authIdentifier = fields.identifier.trim();
        if (/^[^\s@]+@[^\s@]+$/.test(identifier)) {
          authEmail = identifier;
          await auth.signIn(identifier,fields.password);
        } else if (new RegExp('^'+NIM_PATTERN+'$').test(identifier)) await auth.signInNim(identifier,fields.password);
        else throw new Error('Masukkan alamat email atau NIM dengan 6–20 digit.');
      }
    });
    return;
  }
  if (!form.dataset.form) return;
  event.preventDefault();
  if (form.getAttribute('aria-busy') === 'true') return;
  const fields = Object.fromEntries(new FormData(form));
  if (form.dataset.form === 'filters') { submitFilters(fields); return; }
  if (form.dataset.form === 'report' && !validateReportForm(form)) return;
  const action = form.querySelector('button[type="submit"]');
  const actionText = action.textContent;
  const errorBox = form.querySelector('.form-error');
  if (errorBox) errorBox.hidden = true;
  action.disabled = true;
  action.textContent = form.dataset.form === 'report' ? 'Mengirim laporan…' : 'Menyimpan…';
  form.setAttribute('aria-busy','true');
  try {
    if (form.dataset.form === 'identity') await submitIdentity(fields);
    if (form.dataset.form === 'report') await submitReport(form,fields);
    if (form.dataset.form === 'update-report') await submitUpdate(form,fields);
    if (form.dataset.form === 'master') await submitMaster(form,fields);
    if (form.dataset.form === 'cancel') await submitCancel(form);
  } catch (error) { showFormError(form,error.message,form.dataset.form === 'report'); }
  finally {
    action.textContent = actionText;
    action.disabled = false;
    form.removeAttribute('aria-busy');
  }
});

document.querySelector('.skip-link').addEventListener('click',event => {
  event.preventDefault();
  app.querySelector('#konten')?.focus();
});
window.addEventListener('hashchange',() => {
  if (session.state === 'signed-out') authMessage = '';
  render(true);
});
window.addEventListener('pagehide',clearObjectUrls);
function stopSync() {
  syncGeneration++;
  unsubscribe?.();
  unsubscribe = null;
  syncedData = null;
  dataError = '';
}

function getDatabase() {
  databaseConnection ||= connectDatabase(auth.app, auth.useEmulator).catch(error => {
    databaseConnection = null;
    throw error;
  });
  return databaseConnection;
}

async function saveNimRequest(uid,nim) {
  const connection = await getDatabase();
  await connection.saveNimRequest(uid,nim);
}

async function loadIdentity(skipLink = false) {
  if (!auth || !userRole) return;
  stopSync();
  if (!skipLink && session.nimVerified && (location.hash===linkRoute || session.canLinkEmail && !session.googleLinked)) {
    identityState = 'link';
    render(true);
    return;
  }
  const generation = syncGeneration;
  identityState = 'loading';
  render(true);
  try {
    database = await getDatabase();
    if (generation !== syncGeneration) return;
    const identity = await database.readIdentity(session.uid);
    if (generation !== syncGeneration) return;
    identityState = identity?.role === userRole ? 'complete' : 'required';
  } catch (error) {
    if (generation !== syncGeneration) return;
    identityState = 'failure';
    identityMessage = error.code === 'permission-denied'
      ? 'Akses ke data identitas ditolak. Masuk ulang atau hubungi pengelola SIPAS.'
      : 'Periksa koneksi internet dan coba muat kembali identitas akunmu.';
  }
  if (identityState === 'complete') startSync();
  else render(true);
}

function startSync() {
  if (!database || !userRole || identityState !== 'complete') return;
  stopSync();
  const generation = syncGeneration;
  render();
  function failed(error) {
    if (generation !== syncGeneration) return;
    syncedData = null;
    dataError = error.code === 'permission-denied'
      ? 'Akses database ditolak. Masuk ulang atau minta pengelola memeriksa izin dan aturan Firestore.'
      : 'Periksa koneksi internet dan pengaturan Cloud Firestore, lalu coba lagi.';
    render();
  }
  try {
    unsubscribe = database.listen(session,data => {
      if (generation !== syncGeneration) return;
      const first = !syncedData;
      syncedData = data;
      dataError = '';
      refreshRelated(app.querySelector('[data-form="report"]'));
      if (first || !app.querySelector('[data-form="report"],[data-form="update-report"],[data-form="master"]')) render();
    },failed);
  } catch (error) { failed(error); }
}
function showAuthMessage(message,level = 'error') {
  authMessage = message;
  authLevel = level;
  const element = app.querySelector('.auth-message');
  if (!element) { if (message) toast(message); return; }
  element.textContent = message;
  element.hidden = !message;
  element.className = 'auth-message ' + (level === 'info' ? 'info' : 'form-error');
  element.setAttribute('role',level === 'info' ? 'status' : 'alert');
  if (message && level === 'error') element.focus();
}

async function logout() {
  await auth.signOut();
  navigate('#/');
}

async function performAuth(button,doAction) {
  if (!auth || authBusy) return;
  authBusy = true;
  button.disabled = true;
  button.setAttribute('aria-busy','true');
  showAuthMessage('');
  try { await doAction(); }
  catch (error) { showAuthMessage(authErrorMessage(error)); }
  finally {
    authBusy = false;
    button.disabled = false;
    button.removeAttribute('aria-busy');
  }
}

function updateSession(next) {
  const previous = session;
  if (previous.role && previous.role !== next.role && Object.hasOwn(filters,previous.role)) {
    filters[previous.role] = {};
  }
  const changed = previous.state !== next.state || previous.uid !== next.uid || previous.role !== next.role;
  session = next;
  userRole = next.state === 'ready' ? next.role : null;
  if (!changed) {
    const linkChanged = previous.canLinkGoogle !== next.canLinkGoogle || previous.canLinkEmail !== next.canLinkEmail || previous.email !== next.email;
    if (linkChanged && (location.hash===linkRoute || app.querySelector('[data-auth-action="link-google"]'))) render();
    return;
  }
  if (previous.uid && !next.uid) { authEmail = ''; authIdentifier = ''; authMessage = ''; }
  identityState = 'idle';
  if (userRole) {
    authMessage = '';
    const [requestedRole,page] = currentRoute();
    identityReturnRoute = requestedRole === userRole && pages[userRole].includes(page) ? location.hash : ROOTS[userRole];
    if (auth) {
      void loadIdentity();
      return;
    }
    identityState = 'loading';
  }
  stopSync();
  render(true);
}

async function initAuthentication() {
  updateSession({state:'loading'});
  try {
    const config = await resolveFirebaseConfig();
    if (!config) {
      updateSession({state:'setup'});
      return;
    }
    auth = await connectAuth(updateSession,(error,sessionFailed) => {
      if (sessionFailed) updateSession({state:'failure'});
      showAuthMessage(authErrorMessage(error));
    },config);
    if (userRole) void loadIdentity();
  } catch (error) {
    console.error('SIPAS gagal memulai autentikasi.',error);
    updateSession({state:'failure'});
    showAuthMessage(authErrorMessage(error));
  }
}

installAbout();
render();
void initAuthentication();
