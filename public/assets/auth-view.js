import { NIM_PATTERN } from './identity.js';
import { action, accessLayout, html } from './auth-layout.js';
const accountHome = `<h1>Akun SIPAS</h1>
<p class="auth-lead">Masuk dengan akun kampus yang sudah aktif, atau daftar sebagai Mahasiswa baru.</p>
<nav class="account-options" aria-label="Akses akun SIPAS">
  <a href="#/masuk" class="button primary">Masuk</a>
  <a href="#/daftar" class="button secondary">Daftar</a>
</nav>`;

const google = `<svg viewBox="0 0 48 48" aria-hidden="true" width="20" height="20">
  <path fill="#4285f4" d="M43.6 24.5c0-1.4-.1-2.7-.4-4H24v7.6h11a9.3 9.3 0 0 1-4 6.1v5h6.5c3.8-3.5 6.1-8.6 6.1-14.7Z"/>
  <path fill="#34a853" d="M24 44c5.4 0 10-1.8 13.5-4.8l-6.5-5a12.2 12.2 0 0 1-18.2-6.4H6.1V33A20 20 0 0 0 24 44Z"/>
  <path fill="#fbbc05" d="M12.8 27.8a12 12 0 0 1 0-7.6V15H6.1a20 20 0 0 0 0 18l6.7-5.2Z"/>
  <path fill="#ea4335" d="M24 11.9c3 0 5.6 1 7.7 3l5.8-5.8A19.2 19.2 0 0 0 24 4 20 20 0 0 0 6.1 15l6.7 5.2A12 12 0 0 1 24 11.9Z"/>
</svg>`;

const emailField = value => `<div class="field"><label for="auth-email">Email</label><input id="auth-email" name="email" type="email" autocomplete="email" required value="${html(value)}"></div>`;
const nimField = `<div class="field"><label for="auth-nim">NIM</label><input id="auth-nim" name="nim" inputmode="numeric" pattern="${NIM_PATTERN}" maxlength="20" required></div>`;
export const linkGoogleButton = `<button class="button google-button secondary" type="button" data-auth-action="link-google">${google}Tautkan akun Google</button>`;
const eye = crossed => `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
  <path d="M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6Z"/><circle cx="12" cy="12" r="2.5"/>
  ${crossed?'<path d="M4 4l16 16"/>':''}</svg>`;

function passwordField(id,label,register) {
  const hint = register && id==='password';
  const subject = label.toLowerCase();
  return `<div class="field">
    <div class="password-caption"><label for="${id}">${label}</label>${hint?'<small id="password-hint" class="muted">Minimal 8 karakter</small>':''}</div>
    <div class="password-control">
      <input class="password-input" id="${id}" name="${id}" type="password" autocomplete="${register?'new-password':'current-password'}" ${register?'minlength="8"':''} ${hint?'aria-describedby="password-hint"':''} required>
      <button type="button" class="password-toggle" aria-controls="${id}" aria-label="Tampilkan ${subject}" data-password-toggle="${subject}">
        <span data-password-hidden>${eye(false)}</span><span data-password-visible hidden>${eye(true)}</span>
      </button>
    </div></div>`;
}

function credentials(mode,email,identifierValue) {
  const signupNim = mode === 'daftar-nim';
  const signup = mode === 'daftar' || signupNim;
  const reset = mode === 'reset';
  const head = signup ? 'Buat akun SIPAS' : reset ? 'Atur ulang kata sandi' : 'Masuk ke SIPAS';
  const lead = signupNim ? 'Isi NIM dan buat kata sandi. Pengelola kampus akan memverifikasi pendaftaranmu.'
    : signup ? 'Akun baru terdaftar sebagai Mahasiswa. Akses dibuka setelah pengelola mengonfirmasi keanggotaan kampus.'
    : reset ? 'Masukkan email yang kamu gunakan untuk akun SIPAS.'
      : 'Gunakan email, NIM yang sudah aktif, atau akun Google.';
  const controls = reset ? '' : `
      ${passwordField('password','Kata sandi',signup)}
      ${signup ? passwordField('confirmation','Konfirmasi kata sandi',true) : ''}`;
  const buttons = reset || signupNim ? '' : `<div class="auth-separator"><span>atau</span></div>
      <button class="button google-button secondary" type="button" data-auth-action="google">${google}${signup?'Daftar dengan Google':'Masuk dengan Google'}</button>`;
  const links = signup ? '<a href="#/">Kembali</a><a href="#/masuk">Sudah punya akun? Masuk</a>'
    : reset ? '<a href="#/masuk">Kembali ke halaman masuk</a>'
      : '<a href="#/">Kembali</a><a href="#/reset">Lupa kata sandi?</a>';
  const switchMethod = signup ? `<nav class="account-options" aria-label="Metode pendaftaran">
    <a href="#/daftar" class="button ${signupNim?'secondary':'primary'}" ${signupNim?'':'aria-current="page"'}>Daftar dengan email</a>
    <a href="#/daftar/nim" class="button ${signupNim?'primary':'secondary'}" ${signupNim?'aria-current="page"':''}>Daftar dengan NIM</a>
  </nav>` : '';
  const identifier = signupNim ? nimField : signup || reset ? emailField(email)
    : `<div class="field"><label for="auth-identifier">Email atau NIM</label><input id="auth-identifier" name="identifier" autocomplete="username" autocapitalize="none" spellcheck="false" required value="${html(identifierValue)}"></div>`;
  return `<h1>${head}</h1><p class="auth-lead">${lead}</p>
    ${switchMethod}
    <form class="auth-form" data-auth-form="${mode}">
      ${identifier}${controls}
      <button class="button primary" type="submit">${signup?'Buat akun':reset?'Kirim tautan reset':'Masuk'}</button>
    </form>${buttons}<nav class="auth-links" aria-label="Bantuan akun">${links}</nav>`;
}

const stateCopy = {
  loading: ['Memeriksa sesi','Tunggu sebentar saat SIPAS memeriksa akunmu.'],
  setup: ['SIPAS belum terhubung','Konfigurasi Firebase Authentication diperlukan sebelum akun bisa masuk.'],
  verify: ['Verifikasi email','Buka tautan verifikasi dari Firebase, lalu kembali ke halaman ini. Jika email belum terlihat, periksa folder spam atau kirim ulang.'],
  pending: ['Akses menunggu persetujuan','Hubungi pengelola SIPAS untuk mengonfirmasi keanggotaan Polimedia. Untuk akun baru, peran awal adalah Mahasiswa.'],
  'pending-nim': ['Menunggu verifikasi NIM','Simpan kode pendaftaran dan berikan ke pengelola SIPAS untuk mencocokkan NIM dengan data kampus. Kamu bisa masuk dengan NIM setelah disetujui.'],
  failure: ['Sesi tidak dapat dimuat','Periksa koneksi internet, lalu coba lagi.'],
};

export function authView({state,mode,uid,email,identifier,canLinkGoogle,message,level='error'}) {
  let main;
  if (state === 'signed-out') main = mode==='home' ? accountHome : credentials(mode,email,identifier);
  else if (state === 'loading' && mode === 'home') {
    main = `${accountHome}<p class="auth-session-note muted" role="status">Memeriksa sesi aktif…</p>`;
  } else {
    const [title,description] = stateCopy[state] || stateCopy.failure;
    let controls = '';
    if (state==='verify') controls = action('refresh','Sudah verifikasi','primary')+action('resend','Kirim ulang email');
    if (state==='pending') controls = action('refresh','Periksa status akses','primary');
    if (state==='pending-nim') controls = action('refresh','Periksa status verifikasi','primary');
    if (['verify','pending','pending-nim'].includes(state)) controls += action('logout','Keluar');
    if (state==='failure') controls = action('retry','Coba lagi','primary');
    const account = ['verify','pending'].includes(state) && email ? `<p class="auth-account">${html(email)}</p>` : '';
    const receipt = state==='pending-nim' ? `<p class="auth-account">Kode pendaftaran <strong>${html(uid)}</strong></p>` : '';
    main = `<h1>${title}</h1><p class="auth-lead">${description}</p>${account}${receipt}<div class="auth-actions">${controls}</div>`;
    if (state==='pending' && canLinkGoogle) main += linkGoogleButton;
    if (['verify','pending','pending-nim'].includes(state)) main += `<details class="cancel-panel nim-request">
      <summary>Simpan atau perbaiki NIM pendaftaran</summary>
      <form class="auth-form" data-auth-form="simpan-nim">${nimField}
        <button type="submit" class="button secondary">Kirim NIM untuk diperiksa</button>
      </form>
    </details>`;
    if (state==='setup' || state==='failure') main = mode==='home'
      ? `${accountHome}<p class="auth-lead"><strong>${title}.</strong> ${description}</p><div class="auth-actions">${controls}</div>`
      : main+'<nav class="auth-links"><a href="#/">Kembali</a></nav>';
  }
  return accessLayout(main,message,level,mode==='home' && ['signed-out','loading','setup','failure'].includes(state));
}

export function accountLinkView({email,googleLinked,canLinkEmail,canLinkGoogle},message,level) {
  const emailOption = canLinkEmail ? `<form class="auth-form panel" data-auth-form="tautkan-email">
    <h2>Tautkan email</h2>
    ${emailField('')}
    ${passwordField('password','Kata sandi SIPAS',false)}
    <button type="submit" class="button secondary">Kirim tautan verifikasi email</button>
  </form>` : email ? `<p class="auth-account">Email tertaut <strong>${html(email)}</strong></p>` : '';
  const googleOption = canLinkGoogle ? linkGoogleButton : googleLinked ? '<p class="auth-account">Akun Google sudah tertaut.</p>' : '';
  return accessLayout(`<h1>Tautkan metode masuk</h1>
    <p class="auth-lead">NIM sudah terverifikasi. Tambahkan email atau Google agar kamu bisa masuk ke profil yang sama. Penautan bisa dilakukan nanti.</p>
    ${emailOption}${googleOption}
    <div class="auth-actions">
      ${canLinkEmail?action('refresh','Periksa tautan email'):''}
      ${action('continue-link','Lanjutkan ke SIPAS','primary')}
    </div>`,message,level);
}
