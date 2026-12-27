import { useLocation } from "react-router-dom";
import type { VerseRef } from "../types/annotations";

const emptyTrail: readonly VerseRef[] = [];

// Only links followed from verse notes carry this trail. Normal chapter
// navigation starts fresh, and the active passage always comes from the URL.
export function useStudyTrail(): readonly VerseRef[] {
  const { state } = useLocation();
  return state?.studyTrail ?? emptyTrail;
}
