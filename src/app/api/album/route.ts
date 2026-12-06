import { listAlbum } from "@/lib/album-server";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const cursor = new URL(request.url).searchParams.get("before");
  try {
    const page = await listAlbum(cursor);
    if (!page) return Response.json({ error: "Página inválida." }, { status: 400 });
    return Response.json(page, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json({ error: "No pudimos cargar el álbum." }, { status: 503 });
  }
}
