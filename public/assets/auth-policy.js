import { ROLES } from './model.js';

export const NIM_EMAIL_SUFFIX = '@nim.sipas.invalid';
export const isInternalNimEmail = email => email?.toLowerCase().endsWith(NIM_EMAIL_SUFFIX) === true;
export const hasVerifiedNim = claims => claims?.sipasNimVerified === true && claims.sipasRole === 'mahasiswa';

export function resolveAccess(user, claims = {}) {
  if (!user) return { state:'signed-out' };
  const nimVerified = hasVerifiedNim(claims);
  if (isInternalNimEmail(user.email) && (!nimVerified || claims.sipasApproved !== true)) return { state:'pending-nim' };
  if (!user.emailVerified && !nimVerified) return { state:'verify' };
  if (claims.sipasApproved !== true) return { state:'pending' };
  const role = claims.sipasRole ?? 'mahasiswa';
  return Object.hasOwn(ROLES,role) ? { state:'ready', role } : { state:'pending' };
}

const messages = {
  'auth/invalid-email': 'Masukkan alamat email yang valid.',
  'auth/invalid-credential': 'Email atau kata sandi tidak cocok.',
  'auth/wrong-password': 'Email atau kata sandi tidak cocok.',
  'auth/user-not-found': 'Email atau kata sandi tidak cocok.',
  'auth/email-already-in-use': 'Email ini sudah terdaftar. Masuk atau atur ulang kata sandi.',
  'auth/weak-password': 'Gunakan kata sandi minimal 8 karakter sesuai kebijakan Firebase.',
  'auth/password-does-not-meet-requirements': 'Kata sandi belum memenuhi kebijakan proyek Firebase.',
  'auth/popup-closed-by-user': 'Jendela Google ditutup. Coba masuk kembali.',
  'auth/popup-blocked': 'Browser memblokir jendela masuk Google. Izinkan pop-up atau gunakan browser utama.',
  'auth/unauthorized-domain': 'Alamat situs ini belum diizinkan di Firebase Authentication.',
  'auth/operation-not-allowed': 'Metode masuk ini belum diaktifkan di Firebase Authentication.',
  'auth/network-request-failed': 'Koneksi ke Firebase terputus. Periksa internet dan coba lagi.',
  'auth/too-many-requests': 'Terlalu banyak percobaan. Tunggu sebentar sebelum mencoba lagi.',
  'auth/account-exists-with-different-credential': 'Email ini sudah terkait metode masuk yang berbeda. Gunakan metode yang sebelumnya dipakai.',
  'auth/credential-already-in-use': 'Akun Google ini sudah terhubung ke akun SIPAS lain. Pilih akun Google lain.',
  'auth/provider-already-linked': 'Akun Google sudah terhubung.',
  'auth/requires-recent-login': 'Masuk kembali dengan NIM dan kata sandi, lalu coba lagi.',
  'auth/user-disabled': 'Akun dinonaktifkan oleh pengelola.',
  'functions/unauthenticated': 'NIM atau kata sandi tidak cocok, atau akses akun belum aktif.',
  'functions/unavailable': 'Layanan masuk dengan NIM belum tersedia. Coba lagi atau gunakan login email.',
  'functions/not-found': 'Layanan masuk dengan NIM belum aktif. Gunakan login email atau hubungi pengelola.',
};

export function authErrorMessage(error) {
  return messages[error?.code] || (error?.code ? 'Permintaan autentikasi gagal. Periksa konfigurasi Firebase atau coba lagi.' : error?.message) || 'Autentikasi gagal. Coba lagi.';
}
