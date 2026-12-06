import { validatePhoto } from './model.js';

export const STORED_PHOTO_LIMIT = 420 * 1024;

async function loadPhoto(file, url) {
  if (typeof createImageBitmap === 'function') {
    try { return await createImageBitmap(file); }
    catch { /* Use the browser image decoder as a fallback. */ }
  }
  const image = new Image();
  image.src = url;
  try { await image.decode(); }
  catch { throw new Error('Foto tidak dapat dibaca. Pilih berkas JPG atau PNG lain.'); }
  return image;
}

export async function encodePhoto(file) {
  validatePhoto(file);
  const url = URL.createObjectURL(file);
  let image;
  try {
    image = await loadPhoto(file,url);
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d',{alpha:false});
    if (!context) throw new Error('Browser tidak dapat mengolah foto.');
    const originalWidth = image.naturalWidth || image.width;
    const originalHeight = image.naturalHeight || image.height;
    for (const maxSide of [1280,960,640]) {
      const scale = Math.min(1,maxSide / Math.max(originalWidth,originalHeight));
      canvas.width = Math.max(1,Math.round(originalWidth * scale));
      canvas.height = Math.max(1,Math.round(originalHeight * scale));
      context.fillStyle = '#fff';
      context.fillRect(0,0,canvas.width,canvas.height);
      context.drawImage(image,0,0,canvas.width,canvas.height);
      for (const quality of [.82,.62,.45]) {
        const blob = await new Promise(resolve => canvas.toBlob(resolve,'image/jpeg',quality));
        if (blob?.type === 'image/jpeg' && blob.size > 0 && blob.size <= STORED_PHOTO_LIMIT) {
          return new Uint8Array(await blob.arrayBuffer());
        }
      }
    }
    throw new Error('Foto belum dapat diperkecil. Pilih foto yang lebih kecil.');
  } finally {
    image?.close?.();
    URL.revokeObjectURL(url);
  }
}
