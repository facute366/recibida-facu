import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { eventShareHeadline, eventShareImageAlt } from "@/lib/event-identity";
import { coverPhoto } from "@/lib/invitation-photos";

export const alt = eventShareImageAlt;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function OpenGraphImage() {
  const photo = await readFile(join(process.cwd(), "public", coverPhoto.src.slice(1)));
  return new ImageResponse(
    <div style={{ display: "flex", width: "100%", height: "100%", background: "#101010", color: "#f0eddf", padding: 64, alignItems: "center", justifyContent: "space-between" }}>
      <div style={{ display: "flex", flexDirection: "column", gap: 22 }}>
        <span style={{ alignSelf: "flex-start", background: "#c5f545", color: "#101010", padding: "5px 16px", fontSize: 30, fontWeight: 800, letterSpacing: 6 }}>TEJA</span>
        <div style={{ display: "flex", flexDirection: "column", fontSize: 100, fontWeight: 900, letterSpacing: -5, lineHeight: .96 }}>
          <span>{eventShareHeadline[0]}</span><span style={{ color: "#c5f545" }}>{eventShareHeadline[1]}</span>
        </div>
        <span style={{ alignSelf: "flex-start", borderTop: "2px solid #c5f545", paddingTop: 12, fontSize: 37, letterSpacing: 4 }}>17.12.2026</span>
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
