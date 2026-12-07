/** CatalogueText: helpers shared by the importer and the public catalogue. Must match scripts/build-catalogue-dataset.mjs. */

/** Exact-duplicate key: case, whitespace and punctuation insensitive. */
export function titleKey(title: string | null | undefined): string {
  if (title === null || title === undefined) return "";
  let t = title.normalize("NFKC").replace(/\u00a0/g, " ").toLowerCase();
  t = t.replace(/[’'`]/g, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  return t.length > 255 ? t.slice(0, 255) : t;
}

export function slugify(value: string | null | undefined): string {
  const s = (value ?? "").normalize("NFKD").toLowerCase()
    .replace(/[’'`]/g, "").replace(/&/g, " and ").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  return s.length > 90 ? s.slice(0, 90).replace(/-+$/, "") : s;
}
