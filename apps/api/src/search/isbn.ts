// ------------------------------------------------------------------
// ISBN-10 <-> ISBN-13 equivalence (catalog exact lookup only)
// ------------------------------------------------------------------
// The catalog stores each record's ISBN in whatever form the source
// line carried: some rows hold ISBN-13, older rows often hold ISBN-10.
// A user who types the other form of the same book used to miss the
// record (圆神 2009《Y先生的結局》: 9789861333038 missed, 9861333037 hit).
//
// Rules:
//   - Input must already be compact (no spaces / hyphens), X uppercased.
//   - Only a checksum-valid ISBN-10 derives an ISBN-13 (prefix 978,
//     check digit recomputed).
//   - Only a checksum-valid ISBN-13 starting with 978 derives an
//     ISBN-10. 979 has no ISBN-10 form.
//   - Checksum-invalid input keeps the original form only: we never
//     invent an equivalent from a malformed value.
//   - The original form is always the first key.
//
// Scope: this is for the catalog's exact-identifier lookup and its
// match badge. It does not change how book-web-source clues treat
// ISBN labels (BOOK_AI_WEB_SOURCE_CONTEXT_V1 keeps "不转换").

export function isValidIsbn10(id: string): boolean {
  if (!/^[0-9]{9}[0-9X]$/.test(id)) return false;
  let sum = 0;
  for (let i = 0; i < 10; i += 1) {
    const ch = id[i];
    const v = ch === "X" ? 10 : Number(ch);
    sum += v * (10 - i);
  }
  return sum % 11 === 0;
}

export function isValidIsbn13(id: string): boolean {
  if (!/^97[89][0-9]{10}$/.test(id)) return false;
  let sum = 0;
  for (let i = 0; i < 13; i += 1) {
    sum += Number(id[i]) * (i % 2 === 0 ? 1 : 3);
  }
  return sum % 10 === 0;
}

export function isbn10To13(id: string): string | null {
  if (!isValidIsbn10(id)) return null;
  const core = "978" + id.slice(0, 9);
  let sum = 0;
  for (let i = 0; i < 12; i += 1) {
    sum += Number(core[i]) * (i % 2 === 0 ? 1 : 3);
  }
  return core + String((10 - (sum % 10)) % 10);
}

export function isbn13To10(id: string): string | null {
  if (!isValidIsbn13(id) || !id.startsWith("978")) return null;
  const core = id.slice(3, 12);
  let sum = 0;
  for (let i = 0; i < 9; i += 1) {
    sum += Number(core[i]) * (10 - i);
  }
  const check = (11 - (sum % 11)) % 11;
  return core + (check === 10 ? "X" : String(check));
}

/**
 * Keys to look up for a compact ISBN query: the typed form first,
 * then its checksum-derived equivalent when one exists.
 */
export function isbnLookupKeys(compact: string): string[] {
  const id = compact.toUpperCase();
  const other =
    id.length === 10 ? isbn10To13(id) : id.length === 13 ? isbn13To10(id) : null;
  return other && other !== id ? [id, other] : [id];
}
