/**
 * Compression d'une capture d'écran dans le navigateur, avant l'envoi de la preuve de paiement.
 * Canvas, JPEG qualité 0,8, largeur maximale 1 600 px (jamais agrandie), résultat < 2 Mo.
 * Les captures d'un téléphone (PNG de plusieurs Mo) passent ainsi sur un réseau mobile lent.
 */
export const PROOF_TYPES = ['image/png', 'image/jpeg', 'image/webp'];
export const PROOF_MAX_BYTES = 2 * 1024 * 1024;
const MAX_WIDTH = 1600;

export class ImageError extends Error {
  constructor(public kind: 'TYPE' | 'UNREADABLE' | 'TOO_LARGE', message: string) {
    super(message);
    this.name = 'ImageError';
  }
}

type Decoded = { source: CanvasImageSource; width: number; height: number; close: () => void };

/** Décode le fichier (orientation EXIF appliquée quand le navigateur sait le faire). */
async function decode(file: Blob): Promise<Decoded> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
      return { source: bmp, width: bmp.width, height: bmp.height, close: () => bmp.close() };
    } catch {
      /* repli sur <img> ci-dessous */
    }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return { source: img, width: img.naturalWidth, height: img.naturalHeight, close: () => URL.revokeObjectURL(url) };
  } catch (e) {
    URL.revokeObjectURL(url);
    throw e;
  }
}

function encode(src: CanvasImageSource, width: number, height: number, quality: number): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return Promise.reject(new Error('canvas'));
  ctx.fillStyle = '#fff'; // le JPEG n'a pas de transparence : fond blanc plutôt que noir
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(src, 0, 0, width, height);
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('toBlob'))), 'image/jpeg', quality));
}

export async function compressImage(file: File): Promise<Blob> {
  if (!PROOF_TYPES.includes(file.type)) throw new ImageError('TYPE', 'Choisissez une image PNG, JPEG ou WebP (pas de PDF).');
  let img: Decoded;
  try {
    img = await decode(file);
  } catch {
    throw new ImageError('UNREADABLE', 'Cette image ne peut pas être lue. Choisissez-en une autre.');
  }
  try {
    if (!img.width || !img.height) throw new ImageError('UNREADABLE', 'Cette image ne peut pas être lue. Choisissez-en une autre.');
    let width = Math.min(MAX_WIDTH, img.width);
    let quality = 0.8;
    // Premier essai aux valeurs demandées ; si l'image dépasse encore 2 Mo (très rare), on réduit un peu, quelques fois.
    for (let i = 0; i < 6; i++) {
      const height = Math.max(1, Math.round((img.height * width) / img.width));
      const blob = await encode(img.source, width, height, quality);
      if (blob.size < PROOF_MAX_BYTES) return blob;
      quality = Math.max(0.5, quality - 0.1);
      width = Math.max(400, Math.round(width * 0.85));
    }
    throw new ImageError('TOO_LARGE', 'Image trop lourde, choisissez une image plus petite.');
  } catch (e) {
    if (e instanceof ImageError) throw e;
    throw new ImageError('UNREADABLE', 'Cette image ne peut pas être lue. Choisissez-en une autre.');
  } finally {
    img.close();
  }
}
