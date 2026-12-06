import {
  ROLES, IMPACTS, ISSUE_TYPES, STATUSES, PRIORITIES, TRANSITIONS, availableFacilities, isActiveReport,
  duplicateCandidates, filteredReports, sortedQueue, SUGGESTED_CATEGORIES, SUGGESTED_CATEGORY_PREFIX, CUSTOM_CATEGORY, categoryNameKey,
} from './model.js';
import { campusBrand } from './brand.js';

export const NAVIGATION = {
  mahasiswa: [['beranda','Beranda','home'],['umum','Laporan umum','list'],['riwayat','Laporan saya','ticket'],['notifikasi','Notifikasi','bell']],
  sarpras: [['antrean','Antrean','list'],['riwayat','Laporan saya','ticket'],['notifikasi','Notifikasi','bell']],
  admin: [['fasilitas','Data utama','grid'],['laporan','Laporan masuk','list'],['riwayat','Laporan saya','ticket']],
  pimpinan: [['rekap','Rekap laporan','chart'],['riwayat','Laporan saya','ticket']],
};

export const ROOTS = Object.fromEntries(Object.entries(NAVIGATION).map(([role, links]) => [role, route(role, links[0][0])]));

const icons = {
  home: '<path d="M4 10.5 12 4l8 6.5V20H4z"/><path d="M9.5 20v-6h5v6"/>',
  ticket: '<path d="M20 9a3 3 0 0 0 0 6v4H4v-4a3 3 0 0 0 0-6V5h16z"/><path d="M12 8v1m0 2.5v1m0 2.5v1"/>',
  bell: '<path d="M18 8.5a6 6 0 0 0-12 0c0 5-1 6-2 8h16c-1-2-2-3-2-8zM10 20h4"/>',
  list: '<path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/>',
  grid: '<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M4 10h16m-10 0v10"/>',
  chart: '<path d="M4 4v16h16M8 15v-3m4 3V9m4 6V6"/>',
  logOut: '<path d="M10 4H4v16h6m5-12 4 4-4 4m-7-4h11"/>',
  back: '<path d="m14 6-6 6 6 6"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
  photo: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8" cy="9" r="1.5"/><path d="m4 17 5-4 3 2 4-5 4 6"/>',
};

const tones = {
  Dilaporkan:'info', Terverifikasi:'purple', 'Dalam Perbaikan':'wait', 'Menunggu Suku Cadang':'wait',
  Selesai:'purple', Ditolak:'danger', Duplikat:'neutral', Dibatalkan:'neutral', Tinggi:'wait', Sedang:'neutral',
  Rendah:'neutral', Kritis:'danger', Aktif:'purple', Nonaktif:'neutral',
};

const masterTabs = [
  { key:'fasilitas', kind:'facilities', title:'Fasilitas', singular:'fasilitas' },
  { key:'kategori', kind:'categories', title:'Kategori', singular:'kategori' },
  { key:'akun', title:'Akun' },
];

const statusIcons = {
  Dilaporkan: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="2.5" fill="currentColor" stroke="none"/>',
  Terverifikasi: '<circle cx="12" cy="12" r="9"/><path d="m8.5 12 2.5 2.5 4.5-5"/>',
  'Dalam Perbaikan': '<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.7-3.7a6 6 0 0 1-7.9 7.9l-6.9 6.9a2.1 2.1 0 0 1-3-3l6.9-6.9a6 6 0 0 1 7.9-7.9l-3.7 3.7z"/>',
  'Menunggu Suku Cadang': '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  Selesai: '<path d="m4 12 4 4 8-8"/><path d="m11 16 2 2 7-7"/>',
  Ditolak: '<circle cx="12" cy="12" r="9"/><path d="m9 9 6 6m0-6-6 6"/>',
  Duplikat: '<rect x="8" y="8" width="11" height="11" rx="2"/><path d="M5 16V6a2 2 0 0 1 2-2h10"/>',
  Dibatalkan: '<circle cx="12" cy="12" r="9"/><path d="M8 12h8"/>',
  Kritis: '<path d="M12 3 2.5 19h19z"/><path d="M12 9v4m0 3h.01"/>',
  Tinggi: '<path d="m12 5 6 6m-6-6-6 6m6-6v14"/>',
  Sedang: '<path d="M5 12h14"/>',
  Rendah: '<path d="m12 19 6-6m-6 6-6-6m6 6V5"/>',
  Aktif: '<circle cx="12" cy="12" r="5" fill="currentColor" stroke="none"/>',
  Nonaktif: '<circle cx="12" cy="12" r="5"/>',
};
const statusIcon = name => statusIcons[name]
  ? `<svg class="badge-icon" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${statusIcons[name]}</svg>`
  : '';

const dateTime = new Intl.DateTimeFormat('id-ID', { dateStyle:'medium', timeStyle:'short', timeZone:'Asia/Jakarta' });
export const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' })[c]);
const date = value => dateTime.format(new Date(value));
export function route(...parts) { return '#/' + parts.map(encodeURIComponent).join('/'); }
export const badge = name => `<span class="badge ${tones[name] || 'neutral'}">${statusIcon(name)}<span>${escape(name)}</span></span>`;
const icon = name => `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name]}</svg>`;
const btn = (label, url, kind = 'primary') => `<a class="button ${kind}" href="${url}">${escape(label)}</a>`;
const back = (label, url) => `<a class="back" href="${url}">${icon('back')} ${escape(label)}</a>`;
const heading = (title, desc = '', action = '') => `<header class="heading"><div><h1>${escape(title)}</h1>${desc ? `<p>${escape(desc)}</p>` : ''}</div>${action}</header>`;
const panel = (title, content, extra = '') => `<section class="panel ${extra}">${title ? `<h2>${escape(title)}</h2>` : ''}${content}</section>`;
const empty = (title, copy, action = '') => `<div class="empty"><h2>${escape(title)}</h2><p>${escape(copy)}</p>${action}</div>`;
const errors = () => '<div class="form-error" role="alert" tabindex="-1" hidden><p data-error-text></p><button type="button" class="button secondary" data-retry-submit hidden>Coba kirim lagi</button></div>';
const field = (label, id, input) => `<div class="field"><label for="${id}">${escape(label)}</label>${input}<p class="field-error" id="${id}-error" hidden></p></div>`;
const select = (name, label, choices, current = '', extra = '') => field(label, name,
  `<select name="${name}" id="${name}" ${extra}>${choices.map(([value,text]) => `<option value="${escape(value)}" ${value === current ? 'selected' : ''}>${escape(text)}</option>`).join('')}</select>`);
const input = (name, label, value = '', type = 'text', extra = '') => field(label, name, `<input type="${type}" name="${name}" id="${name}" value="${escape(value)}" ${extra}>`);
const notes = (name, label, placeholder) => field(label,name,`<textarea id="${name}" name="${name}" rows="4" maxlength="600" placeholder="${escape(placeholder)}" required></textarea>`);
const upload = (name, label) => field(label, name, `<div class="upload" data-upload="${escape(name)}">
  <div class="upload-empty">${icon('photo')}<div class="upload-copy"><input id="${name}" name="${name}" type="file" accept="image/jpeg,image/png" aria-describedby="${name}-hint"><small id="${name}-hint">Satu foto JPG atau PNG, maksimal 5 MB.</small></div></div>
  <div class="upload-preview" data-upload-preview hidden><img data-upload-img alt="Pratinjau ${escape(label)}" width="320" height="200">
    <div class="upload-preview-meta"><strong data-upload-name></strong><small class="muted" data-upload-size></small>
      <div class="upload-preview-actions"><button type="button" class="button secondary" data-photo-replace="${escape(name)}">Ganti foto</button><button type="button" class="button secondary" data-photo-remove="${escape(name)}">Hapus foto</button></div>
    </div>
  </div>
</div>`);
const optionNames = list => list.map(name => [name,name]);
const categoryChoices = data => data.categories.map(row => [row.id,row.name]);
const submit = label => `<button class="button primary" type="submit">${escape(label)}</button>`;
const muted = text => `<p class="muted">${escape(text)}</p>`;
const details = rows => `<dl class="details">${rows.map(([term,description]) => `<div><dt>${escape(term)}</dt><dd>${escape(description)}</dd></div>`).join('')}</dl>`;
const photo = (id,key,label) => key ? `<figure class="evidence"><img data-ticket="${escape(id)}" data-photo="${escape(key)}" alt="${escape(label)}" width="800" height="500"><figcaption>${escape(label)}</figcaption></figure>` : '';

export function shell(role, page, contents) {
  const about = page === NAVIGATION[role][0][0]
    ? '<button type="button" class="button secondary topbar-about" data-about-open aria-haspopup="dialog">Apa itu SIPAS</button>' : '';
  const create = about && role !== 'mahasiswa'
    ? `<div>${btn('Buat laporan',route(role,'lapor'))}</div>` : '';
  const nav = NAVIGATION[role].map(([path,label,symbol]) => {
    const active = page === path || (role === 'mahasiswa' && path === 'beranda' && page === 'lapor')
      || (role === 'mahasiswa' && path === 'riwayat' && ['tiket','terkirim'].includes(page))
      || (role === 'sarpras' && path === 'antrean' && page === 'tiket')
      || (role === 'admin' && path==='fasilitas' && ['kategori','akun'].includes(page))
      || (role === 'admin' && path==='laporan' && page==='tiket');
    return `<a class="nav-link${active?' is-active':''}" href="${route(role,path)}" ${active?'aria-current="page"':''}>
      ${icon(symbol)}<span>${escape(label)}</span></a>`;
  }).join('');
  return `<div class="workspace"><aside class="sidebar">
    ${campusBrand('',40)}<nav aria-label="Menu ${escape(ROLES[role])}">${nav}
    <button type="button" class="nav-link logout" data-logout>${icon('logOut')}<span>Keluar</span></button></nav>
  </aside><div class="workspace-main">
    <div class="topbar"><span class="desktop-name">Sistem Pengaduan Fasilitas Kampus</span>${campusBrand('mobile-brand',34)}
      <div class="session-label">${about}<span class="role-name">${escape(ROLES[role])}</span></div>
    </div><main class="content" id="konten" tabindex="-1">${create}${contents}</main>
  </div></div>`;
}

function ticketRows(reports, role, { staff = false } = {}) {
  return `<ul class="ticket-list${staff ? ' queue-list' : ''}">${reports.map(report =>
    `<li><a class="ticket-row" href="${route(role,'tiket',report.id)}">
      <div class="ticket-title"><span class="ticket-id">${escape(report.id)}</span><strong>${escape(report.facilityName)}</strong></div>
      <span class="ticket-location">${escape(report.location)}</span>
      ${staff ? badge(report.priority) : ''}
      ${badge(report.status)}
      <time datetime="${escape(report.createdAt)}">${escape(date(report.createdAt))} WIB</time>
    </a></li>`).join('')}</ul>`;
}

function memberReports(data,uid) { return data.reports.filter(row => row.reporterId === uid); }

export function studentView(data, page, id, uid, publicFilters = {}) {
  const own = memberReports(data,uid);
  const create = btn('Buat laporan',route('mahasiswa','lapor'));
  if (page === 'beranda') {
    const latest = own[0];
    const ticket = latest ? `<a class="hero-stub" href="${route('mahasiswa','tiket',latest.id)}"><span>Tiket terakhir</span>
      <strong>${escape(latest.id)}</strong><span>${escape(latest.facilityName)}</span>${badge(latest.status)}</a>` : '';
    return heading('Beranda mahasiswa','Laporkan fasilitas yang rusak atau lihat perkembangan laporanmu.')
      + `<section class="report-hero"><div><h2>Ada fasilitas yang rusak?</h2><p>Pilih lokasi, jelaskan dampaknya, lalu unggah satu foto fasilitas.</p>
      <div class="form-actions">${btn('Buat laporan',route('mahasiswa','lapor'),'accent')}${btn('Lihat laporan umum',route('mahasiswa','umum'),'secondary')}</div></div>${ticket}</section>`
      + panel('Laporan terbaru', own.length ? ticketRows(own.slice(0,3),'mahasiswa')
        + '<div class="panel-actions">'+btn('Lihat semua laporan',route('mahasiswa','riwayat'),'secondary')+'</div>'
        : empty('Belum ada laporan','Tiket akan tampil setelah kamu mengirim laporan.'));
  }
  if (page === 'lapor') return reportForm(data,'mahasiswa');
  if (page === 'umum') return publicReportsView(data,publicFilters,id);
  if (page === 'riwayat') return heading('Laporan saya','Buka tiket untuk melihat status dan riwayat penanganan.',create)
    + (own.length ? ticketRows(own,'mahasiswa') : panel('',empty('Belum ada laporan','Tiket yang kamu kirim akan muncul di sini.')));
  if (page === 'notifikasi') return noticeView(data,'mahasiswa',uid);
  const report = own.find(row => row.id === id);
  if (!report) return missing(route('mahasiswa','riwayat'));
  if (page === 'terkirim') return `<section class="panel receipt">${icon('check')}${heading('Laporan terkirim','Simpan nomor tiket ini untuk memantau penanganan.')}${ticketStamp(report,{copyable:true})}
    <div class="form-actions">${btn('Lihat laporan',route('mahasiswa','tiket',report.id))}${btn('Kembali ke beranda',ROOTS.mahasiswa,'secondary')}</div></section>`;
  return back('Laporan saya',route('mahasiswa','riwayat'))+heading(report.facilityName,'Detail laporan mahasiswa')
    + (report.status==='Dilaporkan' ? cancelForm(report) : '')
    + `<div class="detail-layout">${reportEvidence(data,report)}${timeline(report)}</div>`;
}

function cancelForm(report) {
  return `<details class="cancel-panel"><summary>Batalkan laporan</summary>
    <form data-form="cancel" data-ticket="${escape(report.id)}">
      <p>Tiket ${escape(report.id)} akan berstatus <strong>Dibatalkan</strong> dan tetap tersimpan di riwayat.</p>
      ${errors()}
      <div class="form-actions"><button class="button danger" type="submit">Ya, batalkan laporan</button>
        <button class="button secondary" type="button" data-keep-report>Pertahankan laporan</button></div>
    </form></details>`;
}

export function memberReportView(data,role,page,id,uid) {
  if (page==='lapor') return reportForm(data,role);
  const own = (data.ownReports || data.reports).filter(row => row.reporterId===uid);
  const history = route(role,'riwayat');
  if (page==='riwayat') {
    const links = ticketRows(own,role);
    return heading('Laporan saya','Lihat laporan yang kamu buat.',btn('Buat laporan',route(role,'lapor')))
      + (own.length ? links : panel('',empty('Belum ada laporan','Tiket yang kamu kirim akan muncul di sini.')));
  }
  const report = own.find(row=>row.id===id);
  if (!report) return missing(history);
  if (page==='terkirim') {
    const title = report.status==='Selesai' ? 'Perbaikan tercatat' : 'Laporan terkirim';
    return `<section class="panel receipt">${icon('check')}${heading(title,'Gunakan nomor tiket untuk membuka catatan laporan.')}${ticketStamp(report,{copyable:true})}
      <div class="form-actions">${btn('Lihat laporan',route(role,'tiket',id))}${btn('Laporan saya',history,'secondary')}</div></section>`;
  }
  return back('Laporan saya',history)+heading(report.facilityName,'Detail laporan')
    + `<div class="detail-layout">${reportEvidence(data,report)}${timeline(report)}</div>`;
}

function reportForm(data,role) {
  const facilities = availableFacilities(data);
  const buildingChoices = [...new Set(facilities.map(row => row.building))].map(value => [value,value]);
  const head = back('Beranda',ROOTS[role])+heading('Buat laporan','Pastikan lokasi fasilitas dan foto bukti sudah benar.');
  const recordMode = role==='mahasiswa' ? '' : select('recordMode','Jenis pencatatan',[
    ['baru','Laporkan kerusakan'],['selesai','Catat perbaikan yang sudah selesai']
  ]);
  if (!facilities.length) return head + panel('',empty('Belum ada fasilitas aktif','Hubungi pengelola SIPAS untuk menambahkan fasilitas kampus.'));
  return head + `<form data-form="report" novalidate>
    <div class="detail-layout">
      ${panel('Fasilitas dan lokasi',
        `<div class="field-grid">${select('building','Gedung',[['','Pilih gedung'],...buildingChoices],'','required')}${select('floor','Lantai',[['','Pilih lantai']],'','required disabled')}
         ${select('room','Ruang atau area',[['','Pilih ruang atau area']],'','required disabled')}${select('facilityId','Fasilitas',[['','Pilih fasilitas']],'','required disabled')}</div>`
         + (role==='mahasiswa'?'<div data-related hidden></div>':'')+ muted('Jika fasilitas belum ada di daftar, hubungi pengelola data kampus.'))}
      ${panel('Dampak dan bukti',recordMode + select('issueType','Jenis gangguan',[['','Pilih jenis gangguan'],...Object.entries(ISSUE_TYPES)],'','required')
        + notes('description','Deskripsi kerusakan','Contoh: Pintu lift tidak terbuka setelah tombol ditekan.')
        + select('impact','Dampak',[['','Pilih dampak'],...Object.entries(IMPACTS).map(([id,item]) => [id,item.label])],'','required')
        + (recordMode ? '<div data-repair-note hidden>'+field('Catatan perbaikan','repairNote','<textarea id="repairNote" name="repairNote" rows="3" maxlength="600" disabled></textarea>')+'</div>' : '')
        + upload('photo','Foto pengaduan'))}
    </div>
    ${errors()}
    <div class="form-actions">${submit('Kirim laporan')}${btn('Batal',ROOTS[role],'secondary')}</div>
  </form>`;
}

export function relatedReports(rows, facilityId) {
  const matching=rows.filter(report => report.facilityId===facilityId && isActiveReport(report));
  const count=matching.length;
  return count ? `<aside class="info related"><strong>${count} tiket aktif untuk fasilitas ini</strong>
    <p>Periksa laporan yang sudah masuk sebelum mengirim laporan baru.</p>
    <ul class="related-tickets">${matching.slice(0,3).map(report=>`<li>${escape(report.id)} · ${escape(report.status)} ·
      <time datetime="${escape(report.createdAt)}">${escape(date(report.createdAt))} WIB</time></li>`).join('')}</ul>
    <a class="button secondary" href="${route('mahasiswa','umum',facilityId)}" target="_blank" rel="noopener">Buka daftar terkait di tab baru</a></aside>` : '';
}

export function publicResultsHtml(data, filters, facility) {
  const selected=facility && data.facilities.find(row=>row.id===facility);
  const query=String(filters.query||'').trim().toLowerCase();
  const categories=new Map(data.categories.map(row=>[row.id,row.name]));
  const all = data.publicReports || [];
  const rows=[...all].filter(row =>
    (!selected || row.facilityId===selected.id)
    && (!filters.status || (filters.status==='aktif' ? isActiveReport(row) : row.status===filters.status))
    && (!query || [row.id,row.facilityName,row.location,ISSUE_TYPES[row.issueType],categories.get(row.categoryId)].join(' ').toLowerCase().includes(query))
  ).sort((a,b)=>b.createdAt.localeCompare(a.createdAt));
  if (!all.length) {
    return panel('',empty('Belum ada laporan umum','Belum ada fasilitas kampus yang dilaporkan saat ini.',btn('Buat laporan',route('mahasiswa','lapor'))));
  }
  if (!rows.length) {
    const hasFilter = Boolean(selected || query || filters.status);
    const clearBtn = hasFilter ? '<button type="button" class="button secondary" data-clear>Hapus filter</button>' : '';
    return panel('',empty('Tidak ada laporan yang cocok','Coba kata kunci lain, hapus filter, atau buat laporan bila masalah belum tercatat.',
      `<div class="form-actions">${clearBtn}${btn('Buat laporan',route('mahasiswa','lapor'),'secondary')}</div>`));
  }
  return `<ul class="public-list">${rows.map(row=>`<li class="panel public-row">
    <div class="public-main"><span class="ticket-id">${escape(row.id)}</span><h2>${escape(row.facilityName)}</h2><p class="ticket-location">${escape(row.location)}</p>
      <p class="public-issue">${escape(ISSUE_TYPES[row.issueType] || 'Gangguan fasilitas')}</p></div>
    <div class="public-meta">${badge(row.status)}<time datetime="${escape(row.createdAt)}">Dilaporkan ${escape(date(row.createdAt))} WIB</time></div>
  </li>`).join('')}</ul>`;
}

function publicReportsView(data,filters,facility) {
  const selected=facility && data.facilities.find(row=>row.id===facility);
  const controls=`<form class="filters public-filters" data-form="filters">
      ${input('query','Cari fasilitas, lokasi, gangguan, atau nomor tiket',filters.query || '','search','maxlength="100" placeholder="Contoh: Lift Gedung A"')}
      ${select('status','Status',[['','Semua status'],['aktif','Status aktif'],...optionNames(STATUSES)],filters.status || '')}
      <div class="form-actions">${submit('Cari')}<button type="button" class="button secondary" data-clear>Hapus filter</button></div>
    </form>`;
  const filterCaption=selected ? `<p class="info">Fasilitas: ${escape(selected.name)}</p>` : '';
  return heading('Laporan umum','Cek apakah gangguan fasilitas sudah dilaporkan. Urutan dari laporan terbaru.',btn('Buat laporan',route('mahasiswa','lapor')))
    + panel('',controls+filterCaption)
    + `<div data-filter-results aria-live="polite">${publicResultsHtml(data,filters,facility)}</div>`;
}

function ticketStamp(report, { copyable = false } = {}) {
  const copy = copyable
    ? `<button type="button" class="button secondary ticket-copy" data-copy-ticket="${escape(report.id)}">Salin nomor</button>`
    : '';
  return `<div class="ticket-stamp"><div><small>Nomor tiket</small><strong>${escape(report.id)}</strong></div><div class="ticket-stamp-actions">${badge(report.status)}${copy}</div></div>`;
}
function reportEvidence(data, report) {
  const category = data.categories.find(row => row.id === report.categoryId)?.name;
  const reference = data.reports.find(row => row.id === report.duplicateOf);
  return panel('Informasi laporan',ticketStamp(report,{copyable:true}) + details([
      ['Lokasi',report.location],['Kategori',category || 'Kategori arsip'],
      ['Jenis gangguan',ISSUE_TYPES[report.issueType] || 'Gangguan fasilitas'],['Deskripsi',report.description],['Dampak',IMPACTS[report.impact]?.label || 'Perlu diperiksa'],
      ...(report.duplicateOf ? [['Tiket acuan',report.duplicateOf+(reference ? ' · '+reference.status : '')]] : []),
    ]) + photo(report.id,report.initialPhoto,report.history[0]?.status==='Selesai'?'Foto hasil perbaikan':'Foto pengaduan')
      + photo(report.id,report.resultPhoto,'Foto hasil pemeriksaan'));
}
function timeline(report) {
  const events = [...report.history].reverse();
  return panel('Riwayat penanganan',`<ol class="timeline">${events.map((event,index) =>
    `<li class="${index === 0 ? 'is-latest' : ''}"><div>${index === 0 ? '<span class="timeline-latest">Terbaru</span>' : ''}${badge(event.status)}<time datetime="${escape(event.at)}">${escape(date(event.at))} WIB</time></div>
      <p>${escape(event.note)}</p>${event.estimate ? muted('Estimasi: '+event.estimate) : ''}</li>`).join('')}</ol>`);
}

export function staffResultsHtml(data, filters, role = 'sarpras') {
  const all = data.reports || [];
  const list = sortedQueue(filteredReports(all,filters));
  if (!all.length) {
    return empty('Belum ada laporan masuk','Tiket yang dikirim warga kampus akan tampil di sini.');
  }
  if (!list.length) {
    const hasFilter = Boolean(String(filters.query||'').trim() || filters.category || filters.status || filters.priority);
    const clearBtn = hasFilter ? '<button type="button" class="button secondary" data-clear>Hapus filter</button>' : '';
    return empty('Tidak ada tiket yang cocok','Coba kata kunci lain atau hapus filter untuk melihat semua tiket.',clearBtn);
  }
  return '<div class="queue-head" aria-hidden="true"><span>Tiket dan fasilitas</span><span>Lokasi</span><span>Prioritas</span><span>Status</span><span>Waktu masuk</span></div>'
    + ticketRows(list,role,{staff:true});
}

export function staffView(data,page,id,filters,role = 'sarpras') {
  const staff = role === 'sarpras';
  const listRoute = route(role,staff?'antrean':'laporan');
  if (page === 'notifikasi') return noticeView(data,role);
  if (page === 'tiket') {
    const report = data.reports.find(row => row.id === id);
    if (!report) return missing(listRoute);
    return back(staff?'Antrean':'Laporan masuk',listRoute)+heading(report.facilityName,staff
      ? 'Periksa bukti, prioritas, dan tindakan pada tiket ini.' : 'Lihat status dan riwayat penanganan tiket.')
      + (staff ? `<div class="detail-layout staff-detail"><div class="stack">${reportEvidence(data,report)}${timeline(report)}</div>${updateForm(data,report)}</div>`
        : `<div class="detail-layout">${reportEvidence(data,report)}${timeline(report)}</div>`);
  }
  return heading(staff?'Antrean laporan':'Laporan masuk',staff?'Buka tiket untuk memeriksa bukti dan mencatat tindakan.'
    :'Pantau pengaduan yang masuk dan status penanganannya.') + panel('',`
    <form class="filters" data-form="filters">
      ${input('query','Cari nomor tiket atau fasilitas',filters.query || '','search','maxlength="80"')}
      ${select('category','Kategori',[['','Semua kategori'],...categoryChoices(data)],filters.category || '')}
      ${select('status','Status',[['','Semua status'],...optionNames(STATUSES)],filters.status || '')}
      ${select('priority','Prioritas',[['','Semua prioritas'],...optionNames(PRIORITIES)],filters.priority || '')}
      <div class="form-actions filter-actions">${submit('Terapkan')}<button type="button" class="button secondary" data-clear>Hapus filter</button></div>
    </form>${muted('Urutan berdasarkan prioritas, lalu waktu masuk terbaru.')}
    <div data-filter-results aria-live="polite">${staffResultsHtml(data,filters,role)}</div>
  `);
}

function updateForm(data,report) {
  if (!isActiveReport(report)) return panel('Status akhir',badge(report.status) + muted('Riwayat tindakan tersedia pada tiket ini.'));
  const candidates = duplicateCandidates(data,report);
  const next = TRANSITIONS[report.status].filter(item => item!=='Duplikat' || candidates.length);
  const suggestion = IMPACTS[report.impact]?.priority || 'Sedang';
  return panel('Tindak lanjut',`<form class="stack" data-form="update-report" data-ticket="${escape(report.id)}">
    <div class="info"><strong>Saran awal: ${escape(suggestion)}</strong><p>${report.impact === 'belum' ? 'Dampak masih perlu diverifikasi.' : 'Saran berasal dari dampak pada laporan.'} Isi catatan jika prioritas berubah.</p></div>
    ${select('status','Status berikutnya',[['','Pertahankan status'],...optionNames(next)])}
    ${select('priority','Prioritas akhir',optionNames(PRIORITIES),report.priority,'required')}
    ${candidates.length ? `<div data-status-field="Duplikat" hidden>${select('duplicateOf','Tiket acuan',[['','Pilih tiket acuan'],...candidates.map(row => [row.id,row.id+' · '+row.status])])}</div>` : ''}
    ${notes('note','Catatan tindakan','Jelaskan hasil pemeriksaan, perubahan prioritas, atau tindakan berikutnya.')}
    <div data-status-field="Menunggu Suku Cadang" hidden>${input('estimate','Estimasi atau alasan belum diketahui','','text','maxlength="260"')}</div>
    <div data-status-field="Selesai" hidden>${upload('resultPhoto','Foto hasil pemeriksaan')}</div>
    ${errors()}${submit('Simpan pembaruan')}
  </form>`,'staff-actions');
}

function noticeView(data,role,uid) {
  const reports = role === 'mahasiswa' ? memberReports(data,uid) : data.reports;
  const entries = reports.flatMap(report => (role === 'mahasiswa' ? report.history : report.history.slice(0,1)).map(event => ({report,event})))
    .sort((a,b) => b.event.at.localeCompare(a.event.at));
  return heading('Notifikasi',role==='mahasiswa' ? 'Perkembangan tiket yang kamu kirim.' : 'Tiket baru yang masuk ke antrean.')
    + (entries.length ? `<ul class="notice-list">${entries.map(({report,event}) => `<li><a class="notice-row panel" href="${route(role,'tiket',report.id)}">
     <div>${badge(event.status)}<span class="ticket-id">${escape(report.id)}</span></div><strong>${escape(report.facilityName)}</strong>
     <p>${escape(event.note)}</p><time datetime="${escape(event.at)}">${escape(date(event.at))}</time></a></li>`).join('')}</ul>`
      : panel('',empty('Belum ada notifikasi','Pembaruan tiket akan tampil di sini.')));
}

export function adminView(data,page,part) {
  const tab = masterTabs.find(item => item.key === page) || masterTabs[0];
  const tabs = `<nav class="tabs" aria-label="Jenis data utama">${masterTabs.map(item =>
    `<a href="${route('admin',item.key)}" ${item.key===page?'aria-current="page"':''}>${item.title}</a>`).join('')}</nav>`;
  if (page === 'akun') return heading('Akses akun SIPAS','Peran akun terhubung ke Firebase Authentication.')
    + panel('',tabs + '<h2>Setujui anggota, atur peran, dan hubungkan NIM</h2><p>Pengelola mengatur akses dari terminal VS Code. Panduan tersedia di <code>README.md</code>. Gunakan <code>scripts/set-role.mjs</code> untuk peran dan <code>scripts/set-nim.mjs</code> untuk NIM Mahasiswa.</p>');
  if (part) {
    const record = part === 'baru' ? null : data[tab.kind].find(row => row.id === part);
    if (part !== 'baru' && !record) return missing(route('admin',tab.key));
    return masterEdit(data,tab,record);
  }
  const rows = data[tab.kind];
  const category = new Map(data.categories.map(row => [row.id,row.name]));
  return heading('Data utama','Kelola fasilitas dan kategori kampus.',btn('Tambah '+tab.singular,route('admin',tab.key,'baru')))
    + panel('',tabs + (rows.length ? `<ul class="master-list">${rows.map(row => {
      const info = tab.kind==='facilities' ? [category.get(row.categoryId),row.building,row.floor,row.room].filter(Boolean).join(' · ') : '';
      return `<li><a class="master-row" href="${route('admin',tab.key,row.id)}"><div><strong>${escape(row.name)}</strong>
        ${info ? muted(info) : ''}</div>${badge(row.active?'Aktif':'Nonaktif')}<span class="edit-link">Ubah</span></a></li>`;
    }).join('')}</ul>` : empty('Belum ada data '+tab.singular,'Tambahkan data menggunakan tombol di atas.')));
}
function masterEdit(data,tab,row) {
  const item = row || {};
  let facilityFields = '';
  if (tab.kind === 'facilities') {
    const choices = data.categories.filter(record => record.active || record.id===item.categoryId).map(record => [record.id,record.name]);
    const knownNames = new Set(data.categories.map(record => categoryNameKey(record.name)));
    const suggestions = SUGGESTED_CATEGORIES.filter(name => !knownNames.has(categoryNameKey(name)))
      .map(name => [SUGGESTED_CATEGORY_PREFIX+name,name]);
    facilityFields = select('categoryId','Kategori',[['','Pilih kategori'],...choices,...suggestions,[CUSTOM_CATEGORY,'Lainnya']],
      item.categoryId || '','required')
      + `<div data-custom-category hidden>${input('categoryName','Nama kategori baru','','text','maxlength="80" disabled')}</div>
      <div class="field-grid">${['building','floor','room'].map((key,index) =>
        input(key,['Gedung','Lantai','Ruang atau area'][index],item[key],'text','maxlength="80" required')).join('')}</div>`;
  }
  return back('Data utama',route('admin',tab.key))+heading((row?'Ubah ':'Tambah ')+tab.singular)
    + panel('',`<form class="stack" data-form="master" data-kind="${tab.kind}" data-key="${tab.key}" data-id="${escape(item.id)}">
      ${input('name','Nama '+tab.singular,item.name,'text','maxlength="80" required')}${facilityFields}
      ${select('active','Status data',[['true','Aktif'],['false','Nonaktif']],String(item.active ?? true))}
      ${muted('Data nonaktif tetap tercatat pada riwayat tiket.')}
      ${errors()}<div class="form-actions">${submit('Simpan perubahan')}${btn('Batal',route('admin',tab.key),'secondary')}</div>
    </form>`,'editor');
}

export function recapView(data, filters) {
  const rows = filteredReports(data.reports,filters);
  const counts = new Map(STATUSES.map(status => [status,rows.filter(row => row.status===status).length]));
  const total = rows.length;
  const print = '<button class="button secondary print-action" type="button" data-print>Cetak rekap</button>';
  return heading('Rekap laporan','Ringkasan pengaduan tanpa menampilkan identitas pelapor.',print)
    + panel('',`<form class="filters" data-form="filters">
      ${input('from','Dari tanggal',filters.from || '','date')}${input('to','Sampai tanggal',filters.to || '','date')}
      ${select('category','Kategori',[['','Semua kategori'],...categoryChoices(data)],filters.category || '')}
      ${select('status','Status',[['','Semua status'],...optionNames(STATUSES)],filters.status || '')}
      <div class="form-actions filter-actions">${submit('Terapkan')}<button type="button" class="button secondary" data-clear>Hapus filter</button></div>
    </form>`,'recap-filters')
    + `<p class="print-context">${escape(filters.from || 'Awal data')} sampai ${escape(filters.to || 'akhir data')} · ${escape(data.categories.find(row => row.id===filters.category)?.name || 'Semua kategori')} · ${escape(filters.status || 'Semua status')}</p>`
    + `<div class="metrics">${[['Total tiket',total],['Aktif',rows.filter(isActiveReport).length],['Selesai',counts.get('Selesai')],['Dibatalkan',counts.get('Dibatalkan')]].map(([label,count]) =>
        `<div class="metric"><span>${label}</span><strong>${count}</strong></div>`).join('')}</div>`
    + panel('Jumlah tiket per status',total ? `<div class="chart" aria-label="Jumlah tiket per status">${STATUSES.map(status =>
       `<div class="bar-row">${badge(status)}<meter min="0" max="${total}" value="${counts.get(status)}" aria-label="${status}">${counts.get(status)} dari ${total}</meter><strong>${counts.get(status)}</strong></div>`).join('')}</div>`
       : empty('Tidak ada tiket pada filter ini','Ubah periode, kategori, atau status untuk melihat data lain.'))
    + panel('Rekap per kategori',total ? `<ul class="master-list">${data.categories.map(category => {
       const matching = rows.filter(row => row.categoryId===category.id);
       return matching.length ? `<li><div class="master-row"><strong>${escape(category.name)}</strong><span>${matching.length} tiket</span><span>${matching.filter(item => item.status==='Selesai').length} selesai</span></div></li>` : '';
     }).join('')}</ul>` : muted('Rekap akan muncul saat filter memiliki tiket.'));
}

export function missing(url) {
  return panel('',empty('Halaman tidak ditemukan','Buka kembali menu utama untuk melihat data yang tersedia.',btn('Kembali',url)));
}
