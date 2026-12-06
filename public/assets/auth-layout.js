import { campusBrand } from './brand.js';

export const html = value => String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[char]);
export const action = (name,label,kind='secondary') => `<button class="button ${kind}" type="button" data-auth-action="${name}">${label}</button>`;

const guideButton = `<button type="button" class="button landing-guide" data-about-open aria-haspopup="dialog">
  <span class="landing-guide-icon" aria-hidden="true">?</span>
  <span class="landing-guide-copy"><strong>Apa itu SIPAS</strong><span>Kenali alur laporan dan cara memantau tiket.</span></span>
  <span class="landing-guide-arrow" aria-hidden="true">→</span>
</button>`;

const polimediaMotif = `<svg class="polimedia-motif" viewBox="0 0 420 420" aria-hidden="true" preserveAspectRatio="xMaxYMax slice">
  <polygon points="270,28 402,104 402,256 270,332 138,256 138,104" fill="#5e2977" fill-opacity=".28"/>
  <polygon points="315,78 412,134 412,246 315,302 218,246 218,134" fill="none" stroke="#f5d99c" stroke-opacity=".24" stroke-width="2"/>
  <polygon points="82,250 176,304 176,412 82,466 -12,412 -12,304" fill="#763c8c" fill-opacity=".22"/>
  <polygon points="344,290 410,328 410,404 344,442 278,404 278,328" fill="#f5d99c" fill-opacity=".12"/>
</svg>`;

export function accessLayout(main,message='',level='error',isLanding=false) {
  return `<div class="sign-in${isLanding?' sign-in--landing':''}"><aside class="sign-in-banner" aria-label="Identitas instansi">
      ${polimediaMotif}
      ${campusBrand()}
      <div class="auth-banner-copy"><div class="auth-banner-intro">
        ${isLanding ? polimediaMotif : ''}
        <p class="login-context">Layanan fasilitas kampus</p>
        <p class="auth-banner-title">Sistem Pengaduan Fasilitas Kampus</p>
        <p>Laporkan kerusakan fasilitas dan pantau penanganannya lewat nomor tiket.</p>
      </div>
      ${isLanding?'':'<button type="button" class="button secondary" data-about-open aria-haspopup="dialog">Apa itu SIPAS</button>'}</div>
    </aside>
    <main class="access" id="konten" tabindex="-1">
      <div class="auth-content">${main}
      ${isLanding?guideButton:''}
      <p class="auth-message ${level==='info'?'info':'form-error'}" ${message?'':'hidden'} role="${level==='info'?'status':'alert'}" tabindex="-1">${html(message)}</p></div>
    </main></div>`;
}
