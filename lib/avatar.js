export const AVATAR_TYPES = ['image/png', 'image/jpeg', 'image/webp'];
export const MAX_AVATAR_SOURCE_BYTES = 15 * 1024 * 1024;
export const MAX_AVATAR_DATA_URL_LENGTH = 220000;
const AVATAR_DATA_URL = /^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/i;

export function isSupportedAvatarFile(file) {
  return !!file && AVATAR_TYPES.includes(file.type) && Number.isFinite(file.size)
    && file.size > 0 && file.size <= MAX_AVATAR_SOURCE_BYTES;
}

export function isSafeAvatarDataUrl(value) {
  return typeof value === 'string' && value.length > 0 && value.length <= MAX_AVATAR_DATA_URL_LENGTH
    && AVATAR_DATA_URL.test(value);
}

function decodeImage(file) {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => { URL.revokeObjectURL(objectUrl); resolve(image); };
    image.onerror = () => { URL.revokeObjectURL(objectUrl); reject(new Error('That image could not be opened. Try a PNG, JPEG or WebP image.')); };
    image.src = objectUrl;
  });
}

function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => typeof reader.result === 'string' ? resolve(reader.result) : reject(new Error('The image could not be prepared.'));
    reader.onerror = () => reject(new Error('The image could not be prepared.'));
    reader.readAsDataURL(blob);
  });
}

// Crop the centre to a square, then resize to a fixed avatar size. Output is a small
// JPEG data URL that works well at any display size.
export async function prepareAvatar(file, size = 256) {
  if (!isSupportedAvatarFile(file)) {
    throw new Error('Choose a PNG, JPEG or WebP image 15 MB or smaller.');
  }
  if (typeof document === 'undefined' || typeof Image === 'undefined' || typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') {
    throw new Error('Image editing is not supported in this browser.');
  }
  const image = await decodeImage(file);
  const sourceWidth = image.naturalWidth || image.width;
  const sourceHeight = image.naturalHeight || image.height;
  if (!sourceWidth || !sourceHeight || sourceWidth * sourceHeight > 120_000_000) {
    throw new Error('That image is too large to use as a profile picture.');
  }

  const side = Math.min(sourceWidth, sourceHeight);
  const sx = Math.round((sourceWidth - side) / 2);
  const sy = Math.round((sourceHeight - side) / 2);

  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext('2d', { alpha: false });
  if (!context) throw new Error('Image editing is not supported in this browser.');
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = 'high';
  context.drawImage(image, sx, sy, side, side, 0, 0, size, size);

  let quality = 0.9;
  for (let attempt = 0; attempt < 6; attempt += 1) {
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));
    if (!blob) throw new Error('The image could not be compressed in this browser.');
    const dataUrl = await blobToDataUrl(blob);
    if (isSafeAvatarDataUrl(dataUrl)) return dataUrl;
    quality = Math.max(0.5, quality - 0.1);
  }
  throw new Error('This image could not be reduced enough. Try a smaller image.');
}