/** Keeps letters of all languages, numbers, and safe signs. */
export function safeFileName(name: string) {
  return name.replace(/[^\p{L}\p{M}\p{N} ._-]+/gu, "").trim() || "Project";
}
