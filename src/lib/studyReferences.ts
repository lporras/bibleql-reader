import { BOOKS } from "../data/books";
import { normalize } from "./refs";

// In prose, require a full book name and chapter:verse. The search box's
// prefix matching and chapter clamping would turn ordinary words into links.
const names = new Map(BOOKS.flatMap((book) =>
  [book.nameEs, book.nameEn, normalize(book.nameEs), ...(book.id === "PSA" ? ["Salmo", "Psalm"] : [])]
    .map((name) => [name.toLowerCase(), book] as const)
));
const books = [...names.keys()].join("|").replaceAll(" ", "\\s+");
const citation = new RegExp(
  String.raw`(^|[^\p{L}\d])(${books})\s+(\d{1,3})\s*:\s*(\d{1,3})(?:\s*[-–—]\s*(\d{1,3}))?(?![\p{L}\d]|\s*[-–—:]\s*\d)`,
  "giu"
);

export function* studyReferences(text: string) {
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
  }
}
