import { expect, test } from "vitest";
import { studyReferences } from "./studyReferences";

test("finds full references in prose and keeps their original spelling", () => {
  const text = "Ver Deuteronomio 3:18–20, 1 Juan 2:1 y Salmo 23:4. (Genesis 1:1-3)";
  const refs = [...studyReferences(text)];
  expect(refs.map(({ bookId, chapter, from, to }) => [bookId, chapter, from, to])).toEqual([
    ["DEU", 3, 18, 20], ["1JN", 2, 1, 1], ["PSA", 23, 4, 4], ["GEN", 1, 1, 3]
  ]);
  for (const ref of refs) expect(text.slice(ref.index, ref.index + ref.label.length)).toBe(ref.label);
});

test("skips invalid chapters, partial names, reversed and cross-chapter ranges", () => {
  expect([...studyReferences("Juan 22:1, En 3:4, SanJuan 1:2, Lucas 1:4–2, Juan 3:1–4:3")]).toEqual([]);
});
