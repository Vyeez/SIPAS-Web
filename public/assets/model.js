export const ROLES = {
  mahasiswa: 'Mahasiswa',
  sarpras: 'Petugas Sarpras',
  admin: 'Admin',
  pimpinan: 'Pimpinan',
};

export const IMPACTS = {
  tinggi: { label: 'Fungsi utama terhenti, tanpa alternatif', priority: 'Tinggi' },
  sedang: { label: 'Fungsi terganggu, alternatif tersedia', priority: 'Sedang' },
  rendah: { label: 'Gangguan kosmetik, fungsi tetap berjalan', priority: 'Rendah' },
  belum: { label: 'Dampak belum diketahui', priority: 'Sedang' },
};

export const ISSUE_TYPES = {
  fungsi:'Fasilitas tidak berfungsi', fisik:'Kerusakan fisik', koneksi:'Gangguan koneksi',
  akses:'Akses terhalang', lainnya:'Gangguan lainnya',
};

export const TRANSITIONS = {
  Dilaporkan: ['Terverifikasi', 'Ditolak', 'Duplikat'],
  Terverifikasi: ['Dalam Perbaikan'],
  'Dalam Perbaikan': ['Menunggu Suku Cadang', 'Selesai'],
  'Menunggu Suku Cadang': ['Dalam Perbaikan'],
  Selesai: [],
  Ditolak: [],
  Duplikat: [],
  Dibatalkan: [],
};

export const PRIORITIES = ['Kritis', 'Tinggi', 'Sedang', 'Rendah'];
export const STATUSES = Object.keys(TRANSITIONS);
export const PHOTO_LIMIT = 5 * 1024 * 1024;
const PHOTO_TYPES = ['image/jpeg', 'image/png'];

export function isActiveReport(report) {
  return Boolean(TRANSITIONS[report.status]?.length);
}

export function availableFacilities(data) {
  const activeCategories = new Set(data.categories.filter(row => row.active).map(row => row.id));
  return data.facilities.filter(row => row.active && activeCategories.has(row.categoryId));
}

export function validatePhoto(file) {
  if (!file || !file.size) throw new Error('Pilih satu foto sebagai bukti.');
  if (!PHOTO_TYPES.includes(file.type)) throw new Error('Foto harus berformat JPG atau PNG.');
  if (file.size > PHOTO_LIMIT) throw new Error('Ukuran foto melebihi 5 MB.');
}

function required(value, label, limit = 600) {
  const cleaned = String(value ?? '').trim();
  if (!cleaned) throw new Error(label + ' wajib diisi.');
  if (cleaned.length > limit) throw new Error(label + ' maksimal ' + limit + ' karakter.');
  return cleaned;
}

export function createReport(data, fields, createdAt = new Date().toISOString()) {
  const facility = availableFacilities(data).find(row => row.id === fields.facilityId);
  if (!facility) throw new Error('Pilih fasilitas yang masih aktif.');
  const impact = IMPACTS[fields.impact];
  if (!Object.hasOwn(IMPACTS, fields.impact)) throw new Error('Pilih dampak laporan.');
  const description = required(fields.description, 'Deskripsi');
  const issueType=fields.issueType || 'lainnya';
  if (!Object.hasOwn(ISSUE_TYPES,issueType)) throw new Error('Pilih jenis gangguan fasilitas.');
  const photoId = required(fields.photoId, 'Foto pengaduan', 100);
  const id = required(fields.id,'Nomor tiket',80);
  const completed = fields.recordMode === 'selesai';
  const status = completed ? 'Selesai' : 'Dilaporkan';
  const note = completed ? required(fields.repairNote,'Catatan perbaikan') : 'Tiket diterbitkan.';
  const report = {
    id, reporterId: required(fields.reporterId,'Akun pelapor',128), facilityId: facility.id, categoryId: facility.categoryId,
    facilityName: facility.name, location: [facility.building, facility.floor, facility.room].join(' · '),
    description, issueType, impact: fields.impact, priority: impact.priority, initialPhoto: photoId,
    status, createdAt, history: [{ at: createdAt, status, note }],
  };
  data.reports.unshift(report);
  return report;
}

export function duplicateCandidates(data, report) {
  return data.reports.filter(row => row.id !== report.id && row.facilityId === report.facilityId && isActiveReport(row));
}

export function cancelReport(report, reporterId, at = new Date().toISOString()) {
  if (!report || report.reporterId !== reporterId) throw new Error('Hanya pelapor yang dapat membatalkan tiket.');
  if (report.status !== 'Dilaporkan') throw new Error('Tiket sudah berubah status dan tidak bisa dibatalkan.');
  report.status = 'Dibatalkan';
  report.history.push({ at, status:'Dibatalkan', note:'Dibatalkan oleh pelapor.' });
  return report;
}

export function updateReport(data, id, fields, at = new Date().toISOString()) {
  const report = data.reports.find(row => row.id === id);
  if (!report || !isActiveReport(report)) throw new Error('Status laporan ini sudah final.');
  const currentStatus = report.status;
  const status = fields.status || currentStatus;
  const priority = fields.priority || report.priority;
  if (!PRIORITIES.includes(priority)) throw new Error('Pilih prioritas yang sesuai.');
  if (status !== currentStatus && !TRANSITIONS[currentStatus].includes(status)) {
    throw new Error('Perbarui halaman dan pilih perpindahan status yang tersedia.');
  }
  if (status === currentStatus && priority === report.priority) {
    throw new Error('Pilih status baru atau ubah prioritas.');
  }
  const note = required(fields.note, 'Catatan tindakan');
  const next = { status, priority };
  if (status === 'Duplikat') {
    const candidate = duplicateCandidates(data, report).find(row => row.id === fields.duplicateOf);
    if (!candidate) throw new Error('Pilih tiket acuan aktif untuk fasilitas yang sama.');
    next.duplicateOf = candidate.id;
  }
  if (status === 'Menunggu Suku Cadang' && status !== currentStatus) {
    next.estimate = required(fields.estimate, 'Estimasi atau alasan belum diketahui', 260);
  }
  if (status === 'Selesai') {
    next.resultPhoto = required(fields.photoId, 'Foto hasil', 100);
  }
  const priorityNote = priority === report.priority ? '' : ' Prioritas ' + report.priority + ' → ' + priority + '.';
  Object.assign(report, next);
  report.history.push({ at, status, note: note + priorityNote, ...(next.estimate ? { estimate:next.estimate } : {}) });
  return report;
}

const MASTER_FIELDS = {
  facilities: [['name','Nama fasilitas'],['categoryId','Kategori'],['building','Gedung'],['floor','Lantai'],['room','Ruang atau area']],
  categories: [['name','Nama kategori']],
};

export const SUGGESTED_CATEGORIES = [
  'Fasilitas ruang belajar',
  'Laboratorium dan studio',
  'Listrik dan pencahayaan',
  'Internet dan jaringan',
  'Sanitasi dan air',
  'Pendingin dan ventilasi',
  'Fasilitas umum',
];
export const SUGGESTED_CATEGORY_PREFIX = ':kategori:';
export const CUSTOM_CATEGORY = ':lainnya';
export const validateCategoryName = value => required(value,'Nama kategori',80);
export const categoryNameKey = name => name.normalize('NFKC').trim().replace(/\s+/g,' ').toLowerCase();

export function saveMaster(data, kind, id, fields, makeId) {
  if (!Object.hasOwn(MASTER_FIELDS, kind)) throw new Error('Data utama tidak ditemukan.');
  const existing = id ? data[kind].find(row => row.id === id) : null;
  if (id && !existing) throw new Error('Data utama tidak ditemukan.');
  const values = Object.fromEntries(MASTER_FIELDS[kind].map(([name,label]) => [name,required(fields[name],label,80)]));
  const active = fields.active === 'true';
  if (kind === 'facilities') {
    const category = data.categories.find(row => row.id === values.categoryId);
    if (!category || (!category.active && (active || existing?.categoryId !== values.categoryId))) {
      throw new Error('Pilih kategori yang aktif sebelum mengaktifkan atau memindahkan fasilitas.');
    }
  }
  if (existing) {
    Object.assign(existing, values, { active });
    return existing;
  }
  const entry = { id: makeId(), ...values, active };
  data[kind].push(entry);
  return entry;
}

const dateKey = new Intl.DateTimeFormat('en-CA', { year:'numeric', month:'2-digit', day:'2-digit', timeZone:'Asia/Jakarta' });

function reportDay(value) {
  const parts = Object.fromEntries(dateKey.formatToParts(new Date(value)).map(part => [part.type,part.value]));
  return [parts.year,parts.month,parts.day].join('-');
}

export function filteredReports(reports, filters = {}) {
  const query = String(filters.query || '').trim().toLowerCase();
  return reports.filter(row => {
    const date = filters.from || filters.to ? reportDay(row.createdAt) : '';
    return (!filters.category || row.categoryId === filters.category)
      && (!filters.status || row.status === filters.status)
      && (!filters.priority || row.priority === filters.priority)
      && (!filters.from || date >= filters.from)
      && (!filters.to || date <= filters.to)
      && (!query || [row.id,row.facilityName,row.location].join(' ').toLowerCase().includes(query));
  });
}

export function sortedQueue(reports) {
  return [...reports].sort((a,b) => PRIORITIES.indexOf(a.priority) - PRIORITIES.indexOf(b.priority)
    || b.createdAt.localeCompare(a.createdAt));
}
