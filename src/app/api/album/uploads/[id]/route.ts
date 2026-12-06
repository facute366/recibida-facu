import sharp from "sharp";
import { albumUploadMax, validPhotoId } from "@/lib/album";
import { albumPaths, albumStorage } from "@/lib/album-server";
import { createSupabaseServiceClient } from "@/lib/supabase/service";

export const runtime = "nodejs";
export const maxDuration = 30;

async function optimizePhoto(file: Blob) {
  if (!file.size || file.size > albumUploadMax) return null;
  try {
    const photo = sharp(Buffer.from(await file.arrayBuffer()), { limitInputPixels: 1920 * 1920, failOn: "warning" });
    const { width, height, format, pages } = await photo.metadata();
    if (!width || !height || Math.max(width, height) > 1920 || (pages ?? 1) > 1
      || (format !== "webp" && format !== "jpeg")) return null;
    const image = photo.rotate().flatten({ background: "#161616" });
    const [full, small] = await Promise.all([
      image.clone().webp({ quality: 84 }).toBuffer(),
      image.clone().resize({ width: 420, height: 420, fit: "inside", withoutEnlargement: true }).webp({ quality: 68 }).toBuffer(),
    ]);
    if (full.length > 700_000 || small.length > 100_000) return null;
    return { full, small };
  } catch {
    return null;
  }
}

export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!validPhotoId(id)) return Response.json({ error: "Carga inválida." }, { status: 400 });
  try {
    const client = createSupabaseServiceClient();
    const claim = await client.rpc("claim_album_upload", { photo_id: id });
    if (claim.error) throw claim.error;
    if (claim.data === "ready") return Response.json({ ready: true });
    if (claim.data === "closed") return Response.json({ error: "Se cerró la subida de fotos." }, { status: 403 });
    if (claim.data !== "claimed") return Response.json({ error: "La carga venció o está en proceso." }, { status: 409 });

    const storage = albumStorage(client);
    const [original, thumbnail] = albumPaths(id);
    const download = await storage.download(original);
    if (!download.data) return Response.json({ error: "No encontramos la foto subida." }, { status: 422 });
    const photo = await optimizePhoto(download.data);
    if (!photo) {
      await storage.remove([original]);
      return Response.json({ error: "El archivo no es una foto JPEG o WebP válida, o supera el límite." }, { status: 415 });
    }

    const options = { contentType: "image/webp", cacheControl: "300" };
    const fullResult = await storage.update(original, photo.full, options);
    if (fullResult.error) throw fullResult.error;
    const smallResult = await storage.upload(thumbnail, photo.small, { ...options, upsert: true });
    if (smallResult.error) throw smallResult.error;

    const published = await client.rpc("publish_album_photo", {
      photo_id: id, full_bytes: photo.full.length, small_bytes: photo.small.length,
    });
    if (published.error) throw published.error;
    if (!published.data) {
      await storage.remove([original, thumbnail]);
      return Response.json({ error: "Se cerró la subida de fotos." }, { status: 403 });
    }
    return Response.json({ ready: true }, { status: 201 });
  } catch {
    return Response.json({ error: "No pudimos publicar la foto." }, { status: 503 });
  }
}
