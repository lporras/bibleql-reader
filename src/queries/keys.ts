export const queryKeys = {
  installation: () => ["installation"] as const,
  translations: () => ["translations"] as const,
  introductions: (translationId: string) => ["introductions", translationId] as const,
  passage: (translationId: string, bookId: string, chapter: number) =>
    ["passage", translationId, bookId, chapter] as const,
  concordanceSupport: (translationId: string) => ["concordance-support", translationId] as const,
  concordance: (translationId: string, word: string) => ["concordance", translationId, word] as const,
  search: (translationId: string, query: string) => ["search", translationId, query] as const,
  offlineInstalled: () => ["offline", "installed"] as const,
  offlineAvailability: () => ["offline", "availability"] as const,
  chatgptAccount: () => ["chatgpt", "account"] as const,
  chatgptModels: (sub: string) => ["chatgpt", "models", sub] as const,
  appleAiStatus: (locale: string) => ["appleai", "status", locale] as const
};
