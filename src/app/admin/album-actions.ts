"use server";

import { requireEventAdmin } from "@/lib/admin-auth";
import { albumBatchSize, validPhotoId, type AlbumUsage } from "@/lib/album";
import { albumStorage, cleanExpiredUploads } from "@/lib/album-server";
import { createSupabaseServiceClient } from "@/lib/supabase/service";

export async function readAlbumUsage() {
  await requireEventAdmin();
  const client = createSupabaseServiceClient();
  await cleanExpiredUploads(client).catch(() => {});
  const { data, error } = await client.rpc("album_storage_usage").single<AlbumUsage>();
  return error ? null : data;
}

export async function toggleAlbumUploads(enabled: boolean) {
  await requireEventAdmin();
  if (typeof enabled !== "boolean") return { error: "Configuración inválida." };
  const client = createSupabaseServiceClient();
  const { error } = await client.from("album_settings").update({ enabled }).eq("id", true);
  return error ? { error: "No pudimos guardar la configuración del álbum." } : {};
}

export async function removeAlbumPhotos(ids: string[]) {
  await requireEventAdmin();
  if (!Array.isArray(ids) || !ids.length || ids.length > albumBatchSize
    || !ids.every((id) => typeof id === "string" && validPhotoId(id))) {
    return { error: "Seleccioná hasta 10 fotos por vez." };
  }
  const client = createSupabaseServiceClient();
  const { data: rows, error: readError } = await client.from("album_photos").select("id,path,thumbnail").in("id", ids);
  if (readError) return { error: "No pudimos consultar las fotos elegidas." };
  if (!rows.length) return {};
  const { error: storageError } = await albumStorage(client).remove(rows.flatMap(({ path, thumbnail }) => [path, thumbnail]));
  if (storageError) return { error: "No pudimos borrar los archivos. Podés volver a intentar." };

  const { error } = await client.from("album_photos").delete().in("id", rows.map((row) => row.id));
  if (error) return { error: "Falta actualizar la galería. Volvé a intentar." };
  await cleanExpiredUploads(client).catch(() => {});
  return {};
}
