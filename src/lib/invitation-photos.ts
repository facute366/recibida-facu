const folder = "/facu/WhatsApp Image 2026-12-06 at ";

const portrait = {
  src: folder + "16.12.43 (1).jpeg",
  alt: "Teja de chico con anteojos de sol y remera a rayas",
  position: "50% 36%",
};

export const coverPhoto = portrait;

export const collagePhotos = {
  portrait: {
    src: folder + "16.12.42 (2).jpeg",
    alt: "Teja de chico con la camiseta de Boca",
    position: "50% 23%",
  },
  polaroid: {
    src: folder + "16.12.43 (2).jpeg",
    alt: "Teja de chico sonriendo con una chomba a rayas",
    position: "50% 21%",
  },
};

export const sectionPhotos = {
  attendance: {
    ...portrait,
    alt: "Teja de chico con anteojos, mochila y remera a rayas, levantando el pulgar",
    position: "50% 29%",
  },
  fundraising: {
    src: folder + "16.08.43.jpeg",
    alt: "Teja de chico sentado al borde de la pileta",
    position: "50% 29%",
  },
};

export const filmPhotos = [
  {
    src: folder + "16.08.30.jpeg",
    alt: "Teja de chico con gorra violeta en el auto",
    position: "48% 38%",
  },
  {
    src: folder + "16.12.42 (1).jpeg",
    alt: "Teja de chico levantando dos vasos en el mar",
    position: "50% 40%",
  },
  {
    src: folder + "16.12.42.jpeg",
    alt: "Teja de chico con remera negra y pantalón verde",
    position: "50% 17%",
  },
  {
    src: folder + "16.12.43.jpeg",
    alt: "Teja de chico con buzo azul y una botella",
    position: "51% 14%",
  },
];
