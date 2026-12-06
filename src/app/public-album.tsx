"use client";

import Image from "next/image";
import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { albumBatchSize } from "@/lib/album";
import { compressAlbumPhoto, uploadAlbumPhoto } from "@/lib/album-image";
import { useAlbum } from "./use-album";
import { AlbumGallery } from "./album-gallery";
import { EventCountdown } from "./event-countdown";
import styles from "./album.module.css";

type Selection = { id: number; file: Blob; url: string };

async function albumResponse<T>(response: Response): Promise<T> {
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "No pudimos completar la carga.");
  return data;
}

export function PublicAlbum() {
  const { data, error, loading, refresh } = useAlbum();
  const [selected, setSelected] = useState<Selection[]>([]);
  const [busy, setBusy] = useState<"preparing" | "uploading">();
  const [progress, setProgress] = useState(0);
  const [message, setMessage] = useState("");
  const [failure, setFailure] = useState("");
  const camera = useRef<HTMLInputElement>(null);
  const gallery = useRef<HTMLInputElement>(null);
  const urls = useRef(new Set<string>());
  const nextId = useRef(1);

  useEffect(() => {
    const previews = urls.current;
    return () => { previews.forEach((url) => URL.revokeObjectURL(url)); };
  }, []);

  async function choose(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? []);
    event.target.value = "";
    if (!files.length || busy) return;
    setBusy("preparing");
    setFailure("");
    setMessage("");
    let problem = files.length + selected.length > albumBatchSize ? "Podés preparar hasta 10 fotos por vez." : "";
    try {
      for (const file of files.slice(0, albumBatchSize - selected.length)) {
        try {
          const image = await compressAlbumPhoto(file);
          const url = URL.createObjectURL(image);
          urls.current.add(url);
          const id = nextId.current++;
          setSelected((current) => [...current, { id, file: image, url }]);
        } catch (error) {
          problem = error instanceof Error ? error.message : "No pudimos abrir una de las fotos.";
        }
      }
      setFailure(problem);
    } finally {
      setBusy(undefined);
    }
  }

  function remove(item: Selection) {
    URL.revokeObjectURL(item.url);
    urls.current.delete(item.url);
    setSelected((current) => current.filter(({ id }) => id !== item.id));
  }

  async function upload() {
    if (busy || !selected.length || !data?.enabled) return;
    setBusy("uploading");
    setProgress(0);
    setFailure("");
    setMessage("");
    try {
      const { tickets } = await albumResponse<{ tickets: { id: string; url: string }[] }>(
        await fetch(`/api/album/uploads?count=${selected.length}`, { method: "POST" }),
      );
      let done = 0;
      const errors: string[] = [];
      for (const [index, item] of selected.entries()) {
        try {
          const ticket = tickets[index];
          await uploadAlbumPhoto(ticket.url, item.file, (ratio) => setProgress((index + ratio * .95) / selected.length));
          await albumResponse(await fetch(`/api/album/uploads/${ticket.id}`, { method: "POST" }));
          remove(item);
          done++;
        } catch (error) {
          errors.push(error instanceof Error ? error.message : "No se pudo subir una foto.");
        }
        setProgress((index + 1) / selected.length);
      }
      if (done) setMessage(done === 1 ? "¡Foto subida al álbum!" : `¡${done} fotos subidas al álbum!`);
      if (errors.length) setFailure(`${errors.length === 1 ? "Una foto quedó sin subir" : `${errors.length} fotos quedaron sin subir`}. ${errors[0]}`);
    } catch (error) {
      setFailure(error instanceof Error ? error.message : "No se pudo completar la carga.");
    } finally {
      await refresh();
      setBusy(undefined);
    }
  }

  return (
    <section id="album" className={`panel ${styles.album}`} aria-labelledby="album-title">
      <h2 id="album-title" className="panel-title">EL ÁLBUM DE LA JODA</h2>
      <p className={styles.lead}>Sacá fotos y subilas acá, así después no tengo que andar pidiéndoselas a todos.</p>
      {data?.enabled && <>
        <div className={styles.actions}>
          <button className={styles.primary} type="button" disabled={!!busy || selected.length >= albumBatchSize} onClick={() => camera.current?.click()}>Sacar foto</button>
          <button className={styles.subtle} type="button" disabled={!!busy || selected.length >= albumBatchSize} onClick={() => gallery.current?.click()}>Subir fotos</button>
        </div>
        <input ref={camera} hidden type="file" accept="image/*" capture="environment" onChange={choose} />
        <input ref={gallery} hidden type="file" accept="image/*,.heic,.heif" multiple onChange={choose} />
        {selected.length > 0 && <div className={styles.selection}>
          <ul className={styles.gallery} aria-label="Fotos listas para subir">
            {selected.map((item, index) => (
              <li key={item.id}>
                <div className={styles.thumbnail}>
                  <Image src={item.url} alt={`Vista previa de la foto ${index + 1}`} fill unoptimized sizes="120px" />
                </div>
                <button className={styles.remove} type="button" disabled={!!busy} onClick={() => remove(item)}>Quitar <span className="sr-only">foto {index + 1}</span></button>
              </li>
            ))}
          </ul>
          <button className={styles.primary} type="button" disabled={!!busy} onClick={upload}>
            Subir {selected.length} {selected.length === 1 ? "foto" : "fotos"} al álbum
          </button>
        </div>}
      </>}
      {data && !data.enabled && <EventCountdown placement="album" />}
      {busy === "preparing" && <p role="status">Preparando las fotos…</p>}
      {busy === "uploading" && <div className={styles.progress}>
        <label htmlFor="album-progress">Subiendo fotos · {Math.round(progress * 100)}%</label>
        <progress id="album-progress" max={1} value={progress} />
      </div>}
      {message && <p className="form-message success" role="status">{message}</p>}
      {failure && <p className="form-message error" role="alert">{failure}</p>}
      {error && <p className="form-message error" role="alert">No pudimos actualizar el álbum. <button className={styles.subtle} type="button" onClick={() => void refresh()}>Reintentar</button></p>}
      <div className={styles.albumCount}><strong>{data ? `${data.total} ${data.total === 1 ? "foto" : "fotos"}` : ""}</strong></div>
      {!data && loading && <p role="status">Cargando el álbum…</p>}
      {data?.photos.length ? <AlbumGallery photos={data.photos} /> : data && <p className="empty">Todavía no hay fotos. ¿Quién rompe el hielo?</p>}
      {data?.next && <button className={styles.subtle} type="button" disabled={loading} onClick={() => void refresh(true)}>Cargar más fotos</button>}
    </section>
  );
}
