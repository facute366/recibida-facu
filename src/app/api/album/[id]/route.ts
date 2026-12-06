import { validPhotoId } from "@/lib/album";
import { albumStorage } from "@/lib/album-server";
import { createSupabaseServiceClient } from "@/lib/supabase/service";

export const dynamic = "force-dynamic";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!validPhotoId(id)) return new Response(null, { status: 404 });

  const client = createSupabaseServiceClient();
  const { data: photo, error } = await client.from("album_photos").select("path").eq("id", id).maybeSingle();
  if (error) return new Response(null, { status: 503 });
  if (!photo) return new Response(null, { status: 404 });

  const download = new URL(request.url).searchParams.has("download");
  const signed = await albumStorage(client).createSignedUrl(photo.path, 300, download ? { download: `recibida-${id}.webp` } : {});
  if (!signed.data) return new Response(null, { status: 503 });
  return new Response(null, { status: 307, headers: { Location: signed.data.signedUrl, "Cache-Control": "no-store" } });
}
