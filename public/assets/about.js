const topics = [
  {
    id:'ringkasan', label:'Tentang SIPAS', title:'Apa itu SIPAS Polimedia?',
    intro:'SIPAS adalah Sistem Pengaduan Fasilitas Kampus Politeknik Negeri Media Kreatif. Mahasiswa melaporkan kerusakan fasilitas dan memantau penanganannya lewat nomor tiket.',
    entries:[
      ['Kirim laporan','Pengguna memilih lokasi dan fasilitas, menjelaskan kerusakan, lalu melampirkan foto. SIPAS menerbitkan nomor tiket.'],
      ['Periksa dan tangani','Petugas SARPRAS memeriksa laporan dan memperbarui status hingga penanganan selesai. Mahasiswa dapat mengikuti status pada riwayat tiket.'],
      ['Kelola dan pantau','Admin mengelola data fasilitas dan memantau laporan masuk. Pimpinan melihat rekap untuk memantau penanganan.'],
    ],
  },
  {
    id:'mahasiswa', label:'Mahasiswa', title:'Mahasiswa',
    intro:'Mahasiswa melaporkan kerusakan fasilitas dan mengikuti perkembangan aduannya.',
    entries:[
      ['Buat laporan','Pilih fasilitas dan lokasinya, isi deskripsi kerusakan, dan unggah foto bukti.'],
      ['Pantau tiket','Buka Laporan saya untuk melihat nomor tiket, status, dan riwayat tindakan.'],
      ['Cek laporan lain','Gunakan Laporan umum untuk melihat tiket yang sudah masuk. Kamu dapat membatalkan tiket sendiri selama statusnya masih Dilaporkan.'],
    ],
  },
  {
    id:'sarpras', label:'Petugas SARPRAS', title:'Petugas SARPRAS',
    intro:'Petugas sarana dan prasarana memeriksa laporan, menentukan prioritas, dan mencatat tindakan.',
    entries:[
      ['Periksa antrean','Tinjau lokasi, deskripsi, dan foto bukti pada setiap tiket.'],
      ['Verifikasi laporan','Verifikasi tiket yang sesuai, tolak dengan alasan, atau tandai laporan yang sudah diwakili tiket lain sebagai duplikat.'],
      ['Perbarui penanganan','Catat perkembangan perbaikan. Saat menyelesaikan tiket, unggah foto hasil penanganan.'],
      ['Buat laporan','Laporkan kerusakan baru atau catat perbaikan yang sudah selesai dengan catatan tindakan dan foto hasil.'],
    ],
  },
  {
    id:'admin', label:'Admin', title:'Admin',
    intro:'Admin menjaga data yang dipakai saat mahasiswa membuat laporan dan memantau laporan masuk.',
    entries:[
      ['Kelola fasilitas dan kategori','Tambah atau ubah fasilitas, lokasi, kategori, serta status aktifnya.'],
      ['Pantau laporan masuk','Buka daftar dan detail tiket untuk melihat perkembangan penanganan oleh petugas SARPRAS.'],
      ['Lihat panduan akses','Buka menu Akun untuk membaca panduan yang digunakan pengelola SIPAS saat menyetujui akses dan menetapkan peran.'],
      ['Buat laporan','Laporkan kerusakan baru atau catat perbaikan yang sudah selesai dengan catatan tindakan dan foto hasil.'],
    ],
  },
  {
    id:'pimpinan', label:'Pimpinan', title:'Pimpinan',
    intro:'Pimpinan memantau perkembangan pengaduan kampus dari rekap laporan.',
    entries:[
      ['Lihat rekap','Tinjau jumlah laporan berdasarkan status dan kategori fasilitas.'],
      ['Saring dan cetak','Pilih periode atau kategori yang ingin ditinjau, lalu cetak rekap bila diperlukan.'],
      ['Buat laporan','Laporkan kerusakan baru atau catat perbaikan yang sudah selesai. Detail dan foto laporan sendiri tersedia di Laporan saya.'],
    ],
  },
];

export function installAbout() {
  const dialog = document.createElement('dialog');
  dialog.className = 'sipas-about';
  dialog.id = 'sipas-about';
  dialog.setAttribute('aria-labelledby','sipas-about-title');
  dialog.innerHTML = `
    <div class="sipas-about-header">
      <h2 id="sipas-about-title">Apa itu SIPAS</h2>
      <button type="button" class="sipas-about-close" aria-label="Tutup panduan">×</button>
    </div>
    <div class="sipas-about-body">
      <nav class="sipas-about-menu" aria-label="Topik panduan">
        ${topics.map(({id,label}) => `<button type="button" data-about-topic="${id}" aria-controls="sipas-about-${id}" aria-pressed="false">${label}</button>`).join('')}
      </nav>
      <div class="sipas-about-content">
        <p class="sipas-about-gesture">Usap kiri atau kanan untuk ganti topik.</p>
        ${topics.map(({id,title,intro,entries}) => `<section id="sipas-about-${id}" aria-labelledby="sipas-about-heading-${id}" hidden>
          <h3 id="sipas-about-heading-${id}">${title}</h3><p>${intro}</p>
          <dl>${entries.map(([term,description]) => `<div><dt>${term}</dt><dd>${description}</dd></div>`).join('')}</dl>
        </section>`).join('')}
      </div>
    </div>`;
  document.body.append(dialog);
  const content = dialog.querySelector('.sipas-about-content');
  const menu = dialog.querySelector('.sipas-about-menu');
  const buttons = [...menu.querySelectorAll('[data-about-topic]')];
  const panels = buttons.map(button => document.getElementById(button.getAttribute('aria-controls')));
  let activeTopic = -1;
  let swipe;
  let lastOpener = null;
  dialog.querySelector('.sipas-about-close').addEventListener('click',() => dialog.close());

  function select(index) {
    const button = buttons[index];
    if (!button || index === activeTopic) return button;
    const shift = activeTopic === -1 ? 0 : Math.sign(index - activeTopic) * 8;
    panels[index].style.setProperty('--topic-shift',`${shift}px`);
    buttons.forEach((topic,i) => {
      const active = i === index;
      topic.setAttribute('aria-pressed',String(active));
      panels[i].hidden = !active;
    });
    activeTopic = index;
    content.scrollTop = 0;
    return button;
  }

  document.addEventListener('click',event => {
    const opener = event.target.closest('[data-about-open]');
    if (!opener || dialog.open) return;
    lastOpener = opener;
    const first = select(0);
    content.scrollTop = 0;
    dialog.showModal();
    first.focus();
  });
  menu.addEventListener('click',event => {
    select(buttons.indexOf(event.target.closest('[data-about-topic]')));
  });
  menu.addEventListener('keydown',event => {
    const index = buttons.indexOf(event.target);
    if (index < 0) return;
    const destinations = { ArrowLeft:index - 1, ArrowRight:index + 1, ArrowUp:index - 1, ArrowDown:index + 1, Home:0, End:buttons.length - 1 };
    if (!Object.hasOwn(destinations,event.key)) return;
    event.preventDefault();
    select(destinations[event.key])?.focus();
  });
  content.addEventListener('pointerdown',event => {
    if (event.pointerType !== 'touch' || !event.isPrimary) {
      swipe = undefined;
      return;
    }
    swipe = { id:event.pointerId, x:event.clientX, y:event.clientY };
  });
  content.addEventListener('pointerup',event => {
    if (swipe?.id !== event.pointerId) return;
    const dx = event.clientX - swipe.x;
    const dy = event.clientY - swipe.y;
    swipe = undefined;
    if (Math.abs(dx) >= 55 && Math.abs(dx) >= Math.abs(dy) * 1.45) select(activeTopic - Math.sign(dx));
  });
  content.addEventListener('pointercancel',() => { swipe = undefined; });
  dialog.addEventListener('close',() => {
    swipe = undefined;
    if (lastOpener?.isConnected) lastOpener.focus();
    lastOpener = null;
  });
  dialog.addEventListener('click',event => {
    if (event.target === dialog) dialog.close();
  });
}
