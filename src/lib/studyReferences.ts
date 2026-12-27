import { BOOKS } from "../data/books";
import type { Locale } from "../data/strings";
import { normalize } from "./refs";

// In prose require full names: search-box prefix matching would link ordinary words.
const names = new Map(BOOKS.flatMap((book) =>
  [book.nameEs, book.nameEn, normalize(book.nameEs), ...(book.id === "PSA" ? ["Salmo", "Psalm"] : [])]
    .map((name) => [name.toLowerCase(), book] as const)
));
const books = [...names.keys()].join("|").replaceAll(" ", "\\s+");
const point = String.raw`(\d{1,3})(?:\s*:\s*(\d{1,3}))?`;
const boundary = String.raw`(?![\p{L}\d]|\s*[-–—:]\s*\d)`;
const citation = new RegExp(
  String.raw`(^|[^\p{L}\d])(${books})\s+${point}(?:\s*[-–—]\s*${point})?${boundary}`,
  "giu"
);

export function* studyReferences(text: string) {
  // A numbered book after a comma starts a separate reference.
  const continuation = new RegExp(
    String.raw`\s*,\s*(?![123]\s+\p{L}+\s+\d)((\d{1,3})(?:\s*[-–—]\s*(\d{1,3}))?)${boundary}`, "uy"
  );
  for (const match of text.matchAll(citation)) {
    const [full, prefix, name, chapterText, start, last, end] = match;
    const book = names.get(name.toLowerCase().replace(/\s+/g, " "));
    const chapter = Number(chapterText);
    // In 1:2–3 the last number is a verse. In 1–3 and 1:2–3:4 it is a chapter.
    const endChapter = last && (!start || end) ? Number(last) : chapter;
    const from = start ? Number(start) : null;
    const to = start ? Number(end ?? last ?? start) : null;
    if (!book || !chapter || endChapter < chapter || endChapter > book.chapters) continue;
    if ((!start && end) || from === 0 || to === 0) continue;
    if (chapter === endChapter && from != null && to != null && to < from) continue;
    yield {
      index: match.index + prefix.length,
      label: full.slice(prefix.length),
      bookName: name,
      bookId: book.id, chapter, endChapter, from, to
    };

    if (!start) continue;
    continuation.lastIndex = match.index + full.length;
    let next;
    while ((next = continuation.exec(text))) {
      const [, label, first, last] = next;
      const from = Number(first);
      const to = Number(last ?? first);
      if (!from || to < from) break;
      yield { index: continuation.lastIndex - label.length, label, bookName: null, bookId: book.id, chapter: endChapter, endChapter, from, to };
    }
  }
}

// Expand only recognized citations. A time like 12:30 elsewhere in the
// paragraph must retain its normal pronunciation.
export function spokenStudyText(text: string, locale: Locale): string {
  let result = "";
  let cursor = 0;
  let spanish = locale === "es";
  for (const { index, label, bookName, chapter, endChapter, from, to } of studyReferences(text)) {
    result += text.slice(cursor, index);
    cursor = index + label.length;
    if (bookName) {
      const name = bookName.toLowerCase().replace(/\s+/g, " ");
      const book = names.get(name)!;
      const es = name === book.nameEs.toLowerCase() || name === "salmo";
      const en = name === book.nameEn.toLowerCase() || name === "psalm";
      spanish = es === en ? locale === "es" : es;
      result += bookName + ", ";
    } else {
      // The preceding comma is already in the original text.
      if (!result.endsWith(" ")) result += " ";
    }

    const ch = spanish ? "capítulo" : "chapter";
    const verse = spanish ? "versículo" : "verse";
    const through = spanish ? "al" : "through";
    if (from == null) {
      result += chapter === endChapter ? `${ch} ${chapter}` : `${ch}s ${chapter} ${through} ${endChapter}`;
      continue;
    }
    if (bookName) result += `${ch} ${chapter}, `;
    if (chapter !== endChapter) {
      result += `${verse} ${from} ${spanish ? "hasta el" : "through"} ${ch} ${endChapter}, ${verse} ${to}`;
    } else {
      result += from === to ? `${verse} ${from}` : `${verse}s ${from} ${through} ${to}`;
    }
  }
  return result + text.slice(cursor);
}
