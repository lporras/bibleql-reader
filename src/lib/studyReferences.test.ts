import { expect, test } from "vitest";
import { spokenStudyText, studyReferences } from "./studyReferences";

test("finds full references in prose and keeps their original spelling", () => {
  const text = "Ver Deuteronomio 3:18–20, 1 Juan 2:1 y Salmo 23:4. (Genesis 1:1-3)";
  const refs = [...studyReferences(text)];
  expect(refs.map(({ bookId, chapter, from, to }) => [bookId, chapter, from, to])).toEqual([
    ["DEU", 3, 18, 20], ["1JN", 2, 1, 1], ["PSA", 23, 4, 4], ["GEN", 1, 1, 3]
  ]);
  for (const ref of refs) expect(text.slice(ref.index, ref.index + ref.label.length)).toBe(ref.label);
});

test("skips invalid chapters, partial names, reversed and out-of-bounds ranges", () => {
  expect([...studyReferences("Juan 22:1, En 3:4, SanJuan 1:2, Lucas 1:4–2, Juan 3:1–2:3, Génesis 37–51")]).toEqual([]);
});

test("links comma-separated verses and ranges within the same chapter", () => {
  const text = "Juan 1:1–3,14, 16–18: la creación. Juan 3:16, 2:4";
  const refs = [...studyReferences(text)];
  expect(refs.map(({ label, bookId, chapter, from, to }) => [label, bookId, chapter, from, to])).toEqual([
    ["Juan 1:1–3", "JHN", 1, 1, 3],
    ["14", "JHN", 1, 14, 14],
    ["16–18", "JHN", 1, 16, 18],
    ["Juan 3:16", "JHN", 3, 16, 16]
  ]);
  for (const ref of refs) expect(text.slice(ref.index, ref.index + ref.label.length)).toBe(ref.label);
});

test("recognizes book outlines with whole chapters and ranges spanning chapters", () => {
  const labels = ["Génesis 1:1–2:3", "Génesis 2:4–4:26", "Génesis 5–9", "Génesis 10:1–11:26",
    "Génesis 11:27–25:18", "Génesis 25:19–36:43", "Génesis 37–50", "Génesis 49"];
  const refs = [...studyReferences(labels.map(label => label + ": texto").join(". "))];
  expect(refs.map(ref => ref.label)).toEqual(labels);
  expect(refs.map(({ chapter, from, endChapter, to }) => [chapter, from, endChapter, to])).toEqual([
    [1, 1, 2, 3], [2, 4, 4, 26], [5, null, 9, null], [10, 1, 11, 26],
    [11, 27, 25, 18], [25, 19, 36, 43], [37, null, 50, null], [49, null, 49, null]
  ]);
});

test("speaks citations as chapters and verses without rewriting real times", () => {
  expect(spokenStudyText("A las 12:30 leí Mateo 27:51.", "es"))
    .toBe("A las 12:30 leí Mateo, capítulo 27, versículo 51.");
  expect(spokenStudyText("Juan 1:1–3,14; Romanos 8:1.", "es"))
    .toBe("Juan, capítulo 1, versículos 1 al 3, versículo 14; Romanos, capítulo 8, versículo 1.");
  expect(spokenStudyText("Matthew 27:51–53", "en"))
    .toBe("Matthew, chapter 27, verses 51 through 53");
  expect(spokenStudyText("Job 1:2", "es")).toBe("Job, capítulo 1, versículo 2");
});
