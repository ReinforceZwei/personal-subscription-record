/**
 * Returns true if the filename has a supported image extension.
 */
export function isImageFile(filename: string): boolean {
  return /\.(jpe?g|png|webp|gif)$/i.test(filename)
}
