import "server-only";

import { albumBucket, type AlbumPage, albumPageSize, validPhotoId } from "./album";
import { createSupabaseServiceClient } from "./supabase/service";

export const albumStorage = (client: ReturnType<typeof createSupabaseServiceClient>) => client.storage.from(albumBucket);
export const albumPaths = (id: string) => [`${id}.webp`, `${id}-thumb.webp`];

export async function listAlbum(cursor: string | null): Promise<AlbumPage | null> {
  const client = createSupabaseServiceClient();
  const query = client.from("album_photos").select("id,thumbnail,created_at")
    .order("created_at", { ascending: false }).order("id", { ascending: false }).limit(albumPageSize + 1);
  if (cursor) {
    const [date, id, extra] = cursor.split(",");
    if (!id || extra !== undefined || !validPhotoId(id) || !/^\d{4}-\d{2}-\d{2}T[\d:.]{8,15}(?:Z|\+00:00)$/.test(date)) return null;
    query.or(`created_at.lt.${date},and(created_at.eq.${date},id.lt.${id})`);
  }

  const [rows, count, settings] = await Promise.all([
    query,
    client.from("album_photos").select("id", { head: true, count: "exact" }),
    client.from("album_settings").select("enabled").single(),
  ]);
  if (!rows.data || count.error || !settings.data) throw new Error("No se pudo consultar el álbum");

  const page = rows.data.slice(0, albumPageSize);
  const last = page.at(-1);
  const result: AlbumPage = {
    total: count.count ?? 0,
    enabled: settings.data.enabled,
    next: last && rows.data.length > albumPageSize ? `${last.created_at},${last.id}` : null,
    photos: [],
  };
  if (!last) return result;
  const { data, error } = await albumStorage(client).createSignedUrls(page.map((row) => row.thumbnail), 3600);
  if (error || !data) throw new Error("No se pudieron cargar las miniaturas");
  const urls = new Map(data.map((file) => [file.path, file.signedUrl]));
  result.photos = page.map((row) => ({ id: row.id, created_at: row.created_at, preview: urls.get(row.thumbnail) || "" }));
  return result;
}

export async function cleanExpiredUploads(client: ReturnType<typeof createSupabaseServiceClient>) {
  const { data: expired, error } = await client.rpc("expired_album_uploads");
  if (error) throw error;
  if (!expired?.length) return;
  const { error: deletionError } = await albumStorage(client).remove(expired.flatMap(albumPaths));
  if (deletionError) throw deletionError;
  const { error: clearError } = await client.rpc("clear_album_uploads", { photo_ids: expired });
  if (clearError) throw clearError;
}
