import { createHmac } from "node:crypto";
import { isIP } from "node:net";
import { albumBatchSize, validPhotoId } from "@/lib/album";
import { albumPaths, albumStorage, cleanExpiredUploads } from "@/lib/album-server";
import { createSupabaseServiceClient } from "@/lib/supabase/service";

export async function POST(request: Request) {
  const quantity = Number(new URL(request.url).searchParams.get("count"));
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > albumBatchSize) {
    return Response.json({ error: "Podés subir entre 1 y 10 fotos por vez." }, { status: 400 });
  }

  try {
    const secret = process.env.RSVP_RATE_LIMIT_SECRET;
    if (!secret || secret.length < 32) throw new Error("Falta la clave de límite de cargas");
    const ip = request.headers.get("x-vercel-forwarded-for")?.trim();
    const source = process.env.VERCEL === "1" && ip && isIP(ip) ? ip : "shared";
    const fingerprint = createHmac("sha256", secret)
      .update(`album:${Math.floor(Date.now() / 3_600_000)}:${source}`).digest("hex");
    const client = createSupabaseServiceClient();
    await cleanExpiredUploads(client);
    const { data, error } = await client.rpc("reserve_album_uploads", { quantity, source_hash: fingerprint });
    if (error) throw error;
    if (data?.error === "closed") return Response.json({ error: "Por ahora está cerrada la subida de fotos." }, { status: 403 });
    if (data?.error === "capacity") return Response.json({ error: "El álbum alcanzó su límite de espacio. Las fotos que ya están siguen disponibles." }, { status: 507 });
    if (data?.error === "rate") return Response.json({ error: "Hubo demasiadas cargas. Probá más tarde." }, { status: 429 });
    if (!Array.isArray(data?.ids) || data.ids.length !== quantity || !data.ids.every(validPhotoId)) throw new Error("Reserva inválida");

    const storage = albumStorage(client);
    const tickets = await Promise.all((data.ids as string[]).map(async (id) => {
      const [path] = albumPaths(id);
      const signed = await storage.createSignedUploadUrl(path, { upsert: false });
      if (!signed.data) throw signed.error;
      return { id, url: signed.data.signedUrl };
    }));
    return Response.json({ tickets }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json({ error: "No pudimos preparar la carga. Probá de nuevo." }, { status: 503 });
  }
}
