import { ROLES } from './model.js';
import { currentEntryYear, MIN_ENTRY_YEAR, NIM_PATTERN, NIP_PATTERN } from './identity.js';
import { action, accessLayout, html } from './auth-layout.js';

export function identityView({state,role,message,demo=false}) {
  const roleLabel = ROLES[role];
  const title = state === 'loading' ? 'Memeriksa identitas' : state === 'failure' ? 'Identitas gagal dimuat' : 'Lengkapi identitas';
  let main;
  if (state === 'loading') {
    main = `<div role="status"><h1>${title}</h1><p class="auth-lead">SIPAS sedang memeriksa identitas akunmu.</p></div>`;
  } else if (state === 'failure') {
    main = `<h1>${title}</h1><p class="auth-lead" role="alert">${html(message)}</p>
      <button type="button" class="button primary" data-retry-identity>Coba lagi</button>`;
  } else {
    const student = role === 'mahasiswa';
    const nameLabel = student ? 'Nama lengkap' : 'Nama lengkap beserta gelar';
    const numberLabel = student ? 'NIM' : 'NIP';
    const numberName = student ? 'nim' : 'nip';
    const numberFormat = student ? '6–20 digit' : '18 digit';
    const studentFields = `<div class="field"><label for="identity-program">Program studi (Prodi)</label>
      <input id="identity-program" name="program" maxlength="120" placeholder="Teknologi Rekayasa Multimedia" required></div>
      <div class="field"><label for="identity-year">Tahun angkatan</label>
      <input id="identity-year" name="entryYear" type="number" inputmode="numeric" min="${MIN_ENTRY_YEAR}" max="${currentEntryYear()}" step="1" placeholder="${currentEntryYear()}" required></div>`;
    main = `<h1>${title}</h1><p class="auth-lead">${demo ? 'Isi data contoh' : 'Isi data sesuai identitas kampus'} untuk melanjutkan sebagai <strong>${roleLabel}</strong>.</p>
      <form class="auth-form" data-form="identity">
        <div class="field"><label for="identity-name">${nameLabel}</label>
          <input id="identity-name" name="name" autocomplete="name" maxlength="120" ${student ? '' : 'placeholder="Contoh: Dr. Andi Pratama, M.Kom."'} required></div>
        <div class="field"><label for="identity-number">${numberLabel}</label>
          <input id="identity-number" name="${numberName}" inputmode="numeric" pattern="${student ? NIM_PATTERN : NIP_PATTERN}" maxlength="${student ? 20 : 18}" aria-describedby="identity-number-hint" required></div>
        <p class="identity-hint" id="identity-number-hint">${numberFormat} tanpa spasi.</p>
        ${student ? studentFields : ''}
        <p class="form-error" hidden role="alert" tabindex="-1"></p>
        <button class="button primary" type="submit">Simpan dan lanjutkan</button>
      </form>`;
  }
  return accessLayout(main + `<div class="auth-actions">${action('logout','Keluar')}</div>`);
}
