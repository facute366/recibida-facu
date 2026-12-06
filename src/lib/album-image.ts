import { albumUploadMax } from "./album";

async function decode(file: File) {
  try {
    const bitmap = await createImageBitmap(file);
    return { image: bitmap, release: () => bitmap.close() };
  } catch {
    const url = URL.createObjectURL(file);
    const image = new Image();
    try {
      image.src = url;
      await image.decode();
      return { image, release: () => URL.revokeObjectURL(url) };
    } catch {
      URL.revokeObjectURL(url);
      throw new Error("Este dispositivo no puede abrir esa foto. Si es HEIC, probá exportarla como JPEG.");
    }
  }
}

export async function compressAlbumPhoto(file: File) {
  if ((!file.type.startsWith("image/") && !/\.(jpe?g|webp|png|heic|heif|avif)$/i.test(file.name))
    || /gif|svg/i.test(file.type) || /\.(gif|svg)$/i.test(file.name) || file.size > 25_000_000) {
    throw new Error("Elegí fotos de hasta 25 MB. No se aceptan videos ni GIF.");
  }

  const { image, release } = await decode(file);
  const canvas = document.createElement("canvas");
  try {
    const width = image instanceof HTMLImageElement ? image.naturalWidth : image.width;
    const height = image instanceof HTMLImageElement ? image.naturalHeight : image.height;
    const scale = Math.min(1, 1920 / Math.max(width, height));
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("No pudimos preparar esta foto.");
    context.fillStyle = "#161616";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    for (const quality of [.88, .80, .72, .64]) {
      const webp = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/webp", quality));
      const photo = webp?.type === "image/webp" ? webp
        : await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
      if (photo && photo.size < 420_000) return photo;
      if (photo && quality === .64 && photo.size <= albumUploadMax) return photo;
    }
    throw new Error("No pudimos reducir esta foto. Probá con una imagen más chica.");
  } finally {
    release();
    canvas.width = canvas.height = 0;
  }
}

export function uploadAlbumPhoto(url: string, photo: Blob, onProgress: (progress: number) => void) {
  return new Promise<void>((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open("PUT", url);
    request.setRequestHeader("Content-Type", photo.type);
    request.setRequestHeader("x-upsert", "false");
    request.timeout = 60_000;
    request.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress(event.loaded / event.total);
    };
    request.onload = () => request.status >= 200 && request.status < 300 ? resolve() : reject(new Error("No se pudo subir la foto."));
    request.onerror = request.ontimeout = () => reject(new Error("Se interrumpió la conexión al subir la foto."));
    request.send(photo);
  });
}
