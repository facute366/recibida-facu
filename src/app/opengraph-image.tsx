import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { eventTitle, eventWordmark } from "@/lib/event-identity";
import { coverPhoto } from "@/lib/invitation-photos";

export const alt = `${eventTitle} · Ahora toca festejar`;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function OpenGraphImage() {
  const photo = await readFile(join(process.cwd(), "public", coverPhoto.src.slice(1)));
  return new ImageResponse(
    <div style={{ display: "flex", width: "100%", height: "100%", background: "#101010", color: "#f0eddf", padding: 60, alignItems: "center", justifyContent: "space-between" }}>
      <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
        <span style={{ fontSize: 25, color: "#c5f545", fontWeight: 700, textTransform: "uppercase", letterSpacing: 3 }}>{eventWordmark}</span>
        <div style={{ display: "flex", flexDirection: "column", fontSize: 73, fontWeight: 900, letterSpacing: -4, lineHeight: .98 }}>
          <span>SE TERMINÓ</span><span style={{ color: "#c5f545" }}>LA FACULTAD.</span>
        </div>
        <span style={{ fontSize: 29, fontWeight: 650 }}>Ahora toca festejar.</span>
      </div>
      <div style={{ display: "flex", padding: 10, background: "#f0eddf", boxShadow: "10px 10px #c5f545", transform: "rotate(5deg)" }}>
        {/* ImageResponse renders native images from embedded bytes. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={`data:image/jpeg;base64,${photo.toString("base64")}`} alt={coverPhoto.alt} width={330} height={437} style={{ objectFit: "cover", objectPosition: "center 36%" }} />
      </div>
    </div>,
    size,
  );
}
