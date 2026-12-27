import { useLocation } from "react-router-dom";
import type { VerseRef } from "../types/annotations";

export interface IntroductionOrigin {
  bookId: string;
  chapter: number;
  column: "a" | "b";
  linkIndex: number;
}

export type StudyOrigin = VerseRef | IntroductionOrigin;
const emptyTrail: readonly StudyOrigin[] = [];

interface StudyState {
  studyTrail?: readonly StudyOrigin[];
  restoreIntro?: IntroductionOrigin;
}

// Normal chapter navigation starts fresh. The active passage always comes from the URL.
export function useStudyTrail() {
  const { state, key } = useLocation();
  const { studyTrail = emptyTrail, restoreIntro } = (state as StudyState | null) ?? {};
  return { trail: studyTrail, restoreIntro, key };
}
