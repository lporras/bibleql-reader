import { useQuery, keepPreviousData, type UseQueryResult } from "@tanstack/react-query";
import { gqlRequest } from "../lib/graphql";
import { refFor } from "../lib/refs";
import { offlineBible } from "../platform/offline";
import { queryKeys } from "./keys";
import { useInstallation } from "./useInstallation";
import { useOfflineSource } from "./useOfflineInstalled";
import type { PassageResult } from "../types/bible";

interface PassageResponse {
  passage: PassageResult | null;
}

const QUERY =
  "query($t:String!,$r:String!){ passage(translation:$t, reference:$r){ reference translationName translationNote verses { verse text studyNoteHtml } } }";

async function fetchPassage(translationId: string, reference: string): Promise<PassageResult> {
  const data = await gqlRequest<PassageResponse>(QUERY, { t: translationId, r: reference });
  const p = data.passage;
  return {
    reference: p?.reference ?? reference,
    translationName: p?.translationName ?? translationId,
    translationNote: p?.translationNote ?? "",
    verses: p?.verses ?? []
  };
}

// `slot` isn't part of the cache key — identity is translationId+bookId+chapter,
// so two columns showing the same translation+location correctly share one
// cached fetch. It exists only for callsite clarity:
// usePassage("a", transA, ...) / usePassage("b", transB, ...).
//
// A translation downloaded for offline use is read from its local package
// instead — same result shape, so the cache key doesn't care which source.
export function usePassage(
  slot: "a" | "b",
  translationId: string,
  bookId: string,
  chapter: number,
  enabled: boolean = true
): UseQueryResult<PassageResult> {
  void slot;
  const offline = useOfflineSource(translationId);
  const installation = useInstallation();
  return useQuery({
    queryKey: queryKeys.passage(translationId, bookId, chapter),
    queryFn: () =>
      offline.isLocalNow()
        ? offlineBible.passage(translationId, bookId, chapter)
        : fetchPassage(translationId, refFor(translationId, bookId, chapter)),
    networkMode: offline.networkMode,
    enabled: enabled && offline.ready && (offline.local || installation.ready) && !!translationId && !!bookId,
    staleTime: 5 * 60_000,
    placeholderData: keepPreviousData
  });
}

// BibleQL exposes introductions as a single index for the whole translation.
// Cache it independently so chapter navigation doesn't download it again.
export function useIntroduction(translationId: string, bookId: string, passage: UseQueryResult<PassageResult>) {
  const offline = useOfflineSource(translationId);
  const index = useQuery({
    queryKey: queryKeys.introductions(translationId),
    enabled: offline.ready && !offline.local && passage.isSuccess && !passage.isPlaceholderData,
    staleTime: Infinity,
    queryFn: async () => {
      if (offline.isLocalNow()) return [];
      const data = await gqlRequest<{ bibleIndex: { bookId: string; introductionHtml: string | null }[] }>(
        "query($t:String!){ bibleIndex(translation:$t){ bookId introductionHtml } }",
        { t: translationId }
      );
      return data.bibleIndex;
    }
  });
  if (passage.isPlaceholderData || !passage.data) return null;
  return offline.local
    ? passage.data.introductionHtml
    : index.data?.find((book) => book.bookId === bookId)?.introductionHtml;
}
