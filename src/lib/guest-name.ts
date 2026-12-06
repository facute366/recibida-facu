export function normalizeGuestName(value: string) {
  return value.normalize("NFC").trim().replace(/\s+/gu, " ");
}

export function isValidGuestName(value: string) {
  return [...value].length <= 100 && /^\p{L}[\p{L}\p{M} .'’-]* \p{L}[\p{L}\p{M} .'’-]*$/u.test(value);
}
