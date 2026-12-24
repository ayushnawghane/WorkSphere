const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
const PHOTO_TYPES = new Map<string, string>([
  ["image/jpeg", "jpg"],
  ["image/jpg", "jpg"],
  ["image/png", "png"],
  ["image/webp", "webp"],
]);

/** Checks an uploaded photo. Returns the file extension to save it under, or what is wrong with it. */
export function checkPhoto(photo: File): { ext: string } | { msg: string } {
  const ext = PHOTO_TYPES.get(photo.type);
  if (!ext) return { msg: "Photo must be a JPEG, PNG, or WebP image" };
  if (photo.size > MAX_PHOTO_BYTES) return { msg: "Photo must be smaller than 5 MB" };
  return { ext };
}
