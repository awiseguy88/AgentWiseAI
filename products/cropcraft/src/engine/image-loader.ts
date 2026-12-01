// Image loading + EXIF orientation auto-correction.

const SUPPORTED_MIMES = [
  'image/jpeg', 'image/png', 'image/webp', 'image/avif', 'image/bmp', 'image/gif',
];

export function isSupportedFile(file: File): boolean {
  if (SUPPORTED_MIMES.includes(file.type)) return true;
  return /\.(jpe?g|png|webp|avif|bmp|gif)$/i.test(file.name);
}

// Read EXIF orientation from a JPEG File (best-effort, client-side).
export async function readExifOrientation(file: File): Promise<number> {
  if (!/jpeg/i.test(file.type) && !/\.jpe?g$/i.test(file.name)) return 1;
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const view = new DataView(reader.result as ArrayBuffer);
        if (view.getUint16(0, false) !== 0xffd8) { resolve(1); return; }
        let offset = 2;
        const length = view.byteLength;
        while (offset < length) {
          if (view.getUint8(offset) !== 0xff) { resolve(1); return; }
          const marker = view.getUint8(offset + 1);
          if (marker === 0xe1) {
            // APP1
            const app1Start = offset + 4;
            // check Exif header
            if (view.getUint32(app1Start, false) === 0x45786966) {
              const tiffOffset = app1Start + 6;
              const little = view.getUint16(tiffOffset, false) === 0x4949;
              const tagOffset = view.getUint32(tiffOffset + 4, little);
              const numTags = view.getUint16(tiffOffset + tagOffset, little);
              for (let i = 0; i < numTags; i++) {
                const entry = tiffOffset + tagOffset + 2 + i * 12;
                if (view.getUint16(entry, little) === 0x0112) {
                  resolve(view.getUint16(entry + 8, little));
                  return;
                }
              }
            }
            resolve(1);
            return;
          }
          const segLen = view.getUint16(offset + 2, false);
          offset += 2 + segLen;
        }
        resolve(1);
      } catch {
        resolve(1);
      }
    };
    reader.onerror = () => resolve(1);
    reader.readAsArrayBuffer(file.slice(0, 128 * 1024));
  });
}

// Load a File into an HTMLImageElement, applying EXIF orientation via canvas.
export async function loadImageFile(file: File): Promise<HTMLImageElement> {
  const orientation = await readExifOrientation(file);
  const url = URL.createObjectURL(file);
  const img = new Image();
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error('load failed'));
    img.src = url;
  });
  // Auto-correct orientation by drawing to an intermediate canvas if needed
  if (orientation <= 1) {
    URL.revokeObjectURL(url);
    return img;
  }
  const w = img.naturalWidth;
  const h = img.naturalHeight;
  const canvas = document.createElement('canvas');
  let cw = w, ch = h;
  if (orientation >= 5) { cw = h; ch = w; }
  canvas.width = cw;
  canvas.height = ch;
  const ctx = canvas.getContext('2d')!;
  switch (orientation) {
    case 2: ctx.transform(-1, 0, 0, 1, w, 0); break;
    case 3: ctx.transform(-1, 0, 0, -1, w, h); break;
    case 4: ctx.transform(1, 0, 0, -1, 0, h); break;
    case 5: ctx.transform(0, 1, 1, 0, 0, 0); break;
    case 6: ctx.transform(0, 1, -1, 0, h, 0); break;
    case 7: ctx.transform(0, -1, -1, 0, h, w); break;
    case 8: ctx.transform(0, -1, 1, 0, 0, w); break;
  }
  ctx.drawImage(img, 0, 0);
  URL.revokeObjectURL(url);
  const out = new Image();
  out.src = canvas.toDataURL();
  await new Promise<void>((resolve) => { out.onload = () => resolve(); });
  return out;
}