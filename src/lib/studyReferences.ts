import { BOOKS } from "../data/books";
import { normalize } from "./refs";

// In prose, require a full book name and chapter:verse. The search box's
// prefix matching and chapter clamping would turn ordinary words into links.
const names = new Map(BOOKS.flatMap((book) =>
  [book.nameEs, book.nameEn, normalize(book.nameEs), ...(book.id === "PSA" ? ["Salmo", "Psalm"] : [])]
    .map((name) => [name.toLowerCase(), book] as const)
));
const books = [...names.keys()].join("|").replaceAll(" ", "\\s+");
const verseRange = String.raw`(\d{1,3})(?:\s*[-–—]\s*(\d{1,3}))?(?![\p{L}\d]|\s*[-–—:]\s*\d)`;
const citation = new RegExp(
  String.raw`(^|[^\p{L}\d])(${books})\s+(\d{1,3})\s*:\s*${verseRange}`,
  "giu"
);

export function* studyReferences(text: string) {
  // Only continue immediately after a reference. In "Juan 1:3, 1 Juan 2:1"
  // the second 1 starts a new book name, not a verse in the first chapter.
  const continuation = new RegExp(String.raw`\s*,\s*(?![123]\s+\p{L}+\s+\d+:)(${verseRange})`, "uy");
  for (const match of text.matchAll(citation)) {
    const [full, prefix, name, chapterText, start, end] = match;
    const book = names.get(name.toLowerCase().replace(/\s+/g, " "));
    const chapter = Number(chapterText);
    const from = Number(start);
    const to = Number(end ?? start);
    if (!book || !chapter || chapter > book.chapters || !from || to < from) continue;
    yield {
      index: match.index + prefix.length,
      label: full.slice(prefix.length),
      bookId: book.id, chapter, from, to
    };

    continuation.lastIndex = match.index + full.length;
    let next;
    while ((next = continuation.exec(text))) {
      const [, label, first, last] = next;
      const from = Number(first);
      const to = Number(last ?? first);
      if (!from || to < from) break;
      yield { index: continuation.lastIndex - label.length, label, bookId: book.id, chapter, from, to };
    }
  }
}
