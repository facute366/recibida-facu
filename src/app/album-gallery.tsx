"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { photoUrl, type AlbumPhoto } from "@/lib/album";
import styles from "./album.module.css";

export function AlbumGallery({ photos, selected, onSelect }: {
  photos: AlbumPhoto[];
  selected?: Set<string>;
  onSelect?: (id: string) => void;
}) {
  const [active, setActive] = useState<string>();
  const dialog = useRef<HTMLDialogElement>(null);
  const index = photos.findIndex((photo) => photo.id === active);
  const photo = photos[index];

  useEffect(() => {
    const viewer = dialog.current;
    if (photo && viewer && !viewer.open) viewer.showModal();
    if (!photo && viewer?.open) viewer.close();
  }, [photo]);

  function navigate(direction: number) {
    const target = photos[index + direction];
    if (target) setActive(target.id);
  }

  return (
    <>
      <ul className={styles.gallery}>
        {photos.map((item, position) => (
          <li key={item.id}>
            <button type="button" className={styles.thumbnail} onClick={() => setActive(item.id)} aria-label={`Abrir foto ${position + 1}`}>
              {item.preview && <Image src={item.preview} alt="" unoptimized fill sizes="(min-width: 720px) 20vw, 45vw" />}
            </button>
            {onSelect && <label className={styles.selectPhoto}>
              <input type="checkbox" checked={selected?.has(item.id) ?? false} onChange={() => onSelect(item.id)} />
              Seleccionar <span className="sr-only">foto {position + 1}</span>
            </label>}
          </li>
        ))}
      </ul>
      <dialog ref={dialog} className={styles.viewer} aria-label="Foto del álbum" onClose={() => setActive(undefined)}
        onClick={(event) => { if (event.target === event.currentTarget) dialog.current?.close(); }}
        onKeyDown={(event) => {
          if (event.key === "ArrowLeft") { event.preventDefault(); navigate(-1); }
          if (event.key === "ArrowRight") { event.preventDefault(); navigate(1); }
        }}>
        {photo && <div className={styles.viewerInner}>
          <div className={styles.viewerBar}>
            <span>{index + 1} / {photos.length}</span>
            <a href={photoUrl(photo.id, true)} className={styles.subtle}>Descargar</a>
            <button type="button" className={styles.subtle} onClick={() => dialog.current?.close()}>Cerrar</button>
          </div>
          <div className={styles.fullPhoto}>
            <Image key={photo.id} src={photoUrl(photo.id)} unoptimized fill sizes="100vw" alt={`Foto ${index + 1} del álbum`} />
          </div>
          <div className={styles.viewerBar}>
            <button className={styles.subtle} type="button" disabled={index === 0} onClick={() => navigate(-1)}>← Anterior</button>
            <button className={styles.subtle} type="button" disabled={index + 1 === photos.length} onClick={() => navigate(1)}>Siguiente →</button>
          </div>
        </div>}
      </dialog>
    </>
  );
}
