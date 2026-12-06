export const albumBucket = "recibida-album";
export const albumBatchSize = 10;
export const albumPageSize = 24;
export const albumUploadMax = 1_048_576;

export type AlbumPhoto = {
  id: string;
  created_at: string;
  preview: string;
};

export type AlbumPage = {
  photos: AlbumPhoto[];
  total: number;
  enabled: boolean;
  next: string | null;
};

export type AlbumUsage = {
  album_bytes: number;
  project_bytes: number;
  reserved_bytes: number;
  limit_bytes: number;
};

export const photoUrl = (id: string, download = false) => `/api/album/${id}${download ? "?download=1" : ""}`;
export const validPhotoId = (id: string) => /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id);
