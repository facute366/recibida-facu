import Image from "next/image";
import type { ReactNode } from "react";
import { collagePhotos, filmPhotos, sectionPhotos } from "@/lib/invitation-photos";
import styles from "./invitation.module.css";

export function InvitationCollage() {
  const { portrait, polaroid } = collagePhotos;

  return (
    <div className={styles.collage} role="group" aria-label="Collage de fotos de Teja">
      <span className={styles.spark} aria-hidden="true">✳</span>
      <figure className={styles.mainPhoto}>
        <Image src={portrait.src} alt={portrait.alt} fill
          sizes="(min-width: 1050px) 330px, (min-width: 740px) 27vw, 57vw"
          style={{ objectPosition: portrait.position }} preload />
      </figure>
      <figure className={styles.poolPhoto}>
        <div>
          <Image src={polaroid.src} alt={polaroid.alt} fill
            sizes="(min-width: 1050px) 166px, (min-width: 740px) 14vw, 34vw"
            style={{ objectPosition: polaroid.position }} />
        </div>
      </figure>
    </div>
  );
}

export function InvitationSectionHeader({ section, children }: {
  section: keyof typeof sectionPhotos;
  children: ReactNode;
}) {
  const photo = sectionPhotos[section];

  return (
    <div className={`${styles.sectionHeader} ${section === "fundraising" ? styles.poolHeader : ""}`}>
      {children}
      <figure className={styles.sectionPhoto}>
        <div>
          <Image src={photo.src} alt={photo.alt} fill sizes="(min-width: 740px) 136px, 104px"
            style={{ objectPosition: photo.position }} />
        </div>
      </figure>
    </div>
  );
}

export function InvitationFilm() {
  return (
    <figure className={styles.film} aria-label="Recuerdos de Teja">
      {filmPhotos.map((photo) => (
        <div key={photo.src} className={styles.filmFrame}>
          <Image src={photo.src} alt={photo.alt} fill sizes="(min-width: 1250px) 270px, 24vw"
            style={{ objectPosition: photo.position }} />
        </div>
      ))}
    </figure>
  );
}
