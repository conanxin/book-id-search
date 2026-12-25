import { describe, expect, it } from "vitest";
import {
  isValidIsbn10,
  isValidIsbn13,
  isbn10To13,
  isbn13To10,
  isbnLookupKeys,
} from "./isbn.js";

// Real catalog sample (2026-12-19/20 trial T04): 圆神 2009《Y先生的結局》.
// The catalog row 12698066_000007635142 stores the ISBN-10 form.
const YUANSHEN_13 = "9789861333038";
const YUANSHEN_10 = "9861333037";
// Same work, 上海 2011 edition: a different book, must stay separate.
const SHANGHAI_13 = "9787208098480";

describe("ISBN checksums", () => {
  it("accepts valid ISBN-10 and ISBN-13", () => {
    expect(isValidIsbn10(YUANSHEN_10)).toBe(true);
    expect(isValidIsbn13(YUANSHEN_13)).toBe(true);
    expect(isValidIsbn10("080442957X")).toBe(true);
  });

  it("rejects a wrong check digit", () => {
    expect(isValidIsbn10("9861333038")).toBe(false);
    expect(isValidIsbn13("9789861333039")).toBe(false);
  });

  it("rejects wrong shapes", () => {
    expect(isValidIsbn10("98613330")).toBe(false);
    expect(isValidIsbn13("1234567890123")).toBe(false);
  });
});

describe("ISBN-10 <-> ISBN-13", () => {
  it("圆神版: 13 -> 10 and back", () => {
    expect(isbn13To10(YUANSHEN_13)).toBe(YUANSHEN_10);
    expect(isbn10To13(YUANSHEN_10)).toBe(YUANSHEN_13);
  });

  it("check digit X survives the round trip", () => {
    expect(isbn10To13("080442957X")).toBe("9780804429573");
    expect(isbn13To10("9780804429573")).toBe("080442957X");
  });

  it("979 has no ISBN-10 form", () => {
    expect(isbn13To10("9791034304441")).toBeNull();
  });

  it("invalid checksums are never converted", () => {
    expect(isbn13To10("9789861333039")).toBeNull();
    expect(isbn10To13("9861333038")).toBeNull();
  });
});

describe("isbnLookupKeys", () => {
  it("typed form first, equivalent second", () => {
    expect(isbnLookupKeys(YUANSHEN_13)).toEqual([YUANSHEN_13, YUANSHEN_10]);
    expect(isbnLookupKeys(YUANSHEN_10)).toEqual([YUANSHEN_10, YUANSHEN_13]);
  });

  it("lowercase x is treated as X", () => {
    expect(isbnLookupKeys("080442957x")).toEqual(["080442957X", "9780804429573"]);
  });

  it("上海版 never yields the 圆神 keys", () => {
    const keys = isbnLookupKeys(SHANGHAI_13);
    expect(keys).not.toContain(YUANSHEN_10);
    expect(keys).not.toContain(YUANSHEN_13);
  });

  it("invalid or non-ISBN input keeps only itself", () => {
    expect(isbnLookupKeys("9789861333039")).toEqual(["9789861333039"]);
    expect(isbnLookupKeys("9791034304441")).toEqual(["9791034304441"]);
    expect(isbnLookupKeys("12698066")).toEqual(["12698066"]);
    expect(isbnLookupKeys("000007635142")).toEqual(["000007635142"]);
  });
});
