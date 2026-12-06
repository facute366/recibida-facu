"use client";

import { useEffect, useState } from "react";
import { albumBatchSize, photoUrl, type AlbumUsage } from "@/lib/album";
import { AlbumGallery } from "../album-gallery";
import { useAlbum } from "../use-album";
import styles from "../album.module.css";
import { readAlbumUsage, removeAlbumPhotos, toggleAlbumUploads } from "./album-actions";

const mb = (bytes: number) => `${new Intl.NumberFormat("es-AR", { maximumFractionDigits: 2 }).format(bytes / 1_000_000)} MB`;

export function AlbumAdmin() {
  const { data, error, loading, refresh } = useAlbum();
  const [usage, setUsage] = useState<AlbumUsage | null>();
  const [selected, setSelected] = useState(new Set<string>());
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    let active = true;
    readAlbumUsage().then((value) => { if (active) setUsage(value); }, () => { if (active) setUsage(null); });
    return () => { active = false; };
  }, [data?.total, data?.enabled]);

  function toggle(id: string) {
    setSelected((current) => {
      const next = new Set(current);
      if (!next.delete(id) && next.size < albumBatchSize) next.add(id);
      return next;
    });
  }

  const ids = (data?.photos ?? []).filter((photo) => selected.has(photo.id)).map((photo) => photo.id);

  async function run(task: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setFailure("");
    setMessage("");
    try { await task(); }
    catch (error) { setFailure(error instanceof Error ? error.message : "No pudimos completar la operación."); }
    finally { setBusy(false); }
  }

  function remove() {
    if (!ids.length || !window.confirm(`¿Eliminar ${ids.length === 1 ? "esta foto" : `estas ${ids.length} fotos`} del álbum?`)) return;
    void run(async () => {
      const result = await removeAlbumPhotos(ids);
      if (result.error) throw new Error(result.error);
      setSelected(new Set());
      await Promise.all([refresh(), readAlbumUsage().then(setUsage)]);
      setMessage("Fotos eliminadas.");
    });
  }

  function download() {
    if (!ids.length) return;
    void run(async () => {
      const { zipSync } = await import("fflate");
      const files: Record<string, Uint8Array> = {};
      for (const id of ids) {
        const response = await fetch(photoUrl(id), { signal: AbortSignal.timeout(20_000) });
        if (!response.ok) throw new Error("Una de las fotos ya no está disponible.");
        files[`recibida-${id}.webp`] = new Uint8Array(await response.arrayBuffer());
      }
      const zip = new Uint8Array(zipSync(files, { level: 0 }));
      const url = URL.createObjectURL(new Blob([zip], { type: "application/zip" }));
      const link = document.createElement("a");
      link.href = url;
      link.download = "album-recibida-teja.zip";
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
      setMessage("ZIP preparado.");
    });
  }

  return (
    <section className={`panel ${styles.album}`} id="album-admin" aria-labelledby="album-admin-title">
      <h2 id="album-admin-title" className="panel-title">Álbum de fotos</h2>
      <div className={styles.actions}>
        {data && <button className={styles.primary} disabled={busy} type="button" onClick={() => void run(async () => {
          const result = await toggleAlbumUploads(!data.enabled);
          if (result.error) throw new Error(result.error);
          await refresh();
          setMessage(data.enabled ? "Carga deshabilitada." : "Carga habilitada.");
        })}>{data.enabled ? "Deshabilitar cargas" : "Habilitar cargas"}</button>}
        {data && <strong>{data.total} {data.total === 1 ? "foto" : "fotos"}</strong>}
      </div>
      {usage && <dl className={styles.usage}>
        <div><dt>Usado por el álbum</dt><dd>{mb(usage.album_bytes)}</dd></div>
        <div><dt>Uso total de Storage</dt><dd>{mb(usage.project_bytes)}</dd></div>
        <div><dt>Reservado temporalmente</dt><dd>{mb(usage.reserved_bytes)}</dd></div>
        <div><dt>Disponible para nuevas cargas</dt><dd>{mb(Math.max(0, usage.limit_bytes - usage.project_bytes - usage.reserved_bytes))}</dd></div>
      </dl>}
      {usage === null && <p className="note">No pudimos calcular el espacio disponible.</p>}
      {error && <p className="form-message error" role="alert">No pudimos actualizar el álbum. <button className={styles.subtle} type="button" onClick={() => void refresh()}>Reintentar</button></p>}
      {data?.photos.length ? <>
        <div className={styles.actions}>
          <span>{ids.length} de 10 seleccionadas</span>
          <button className={styles.subtle} type="button" disabled={!ids.length || busy} onClick={download}>Descargar ZIP</button>
          <button className={styles.subtle} type="button" disabled={!ids.length || busy} onClick={remove}>{ids.length === 1 ? "Eliminar foto" : "Eliminar selección"}</button>
        </div>
        <AlbumGallery photos={data.photos} selected={selected} onSelect={toggle} />
      </> : data && <p className="empty">Todavía no hay fotos en el álbum.</p>}
      {data?.next && <button className={styles.subtle} type="button" disabled={loading} onClick={() => void refresh(true)}>Cargar más fotos</button>}
      {!data && loading && <p role="status">Cargando álbum…</p>}
      {busy && <p role="status">Procesando…</p>}
      {message && <p className="form-message success" role="status">{message}</p>}
      {failure && <p className="form-message error" role="alert">{failure}</p>}
    </section>
  );
}
