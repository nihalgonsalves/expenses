import { type QueryClient, useQueryClient } from "@tanstack/react-query";

import { PAGES_CACHE } from "#/config";
import { queryCache } from "#/state/query-cache";

import { useInvalidateRouter } from "./use-invalidate-router";

export const clearSavedData = async (queryClient: QueryClient) => {
  queryClient.clear();
  await queryCache.clear();
  // undefined outside secure contexts
  if ("caches" in globalThis) await caches.delete(PAGES_CACHE);
};

export const useResetCache = () => {
  const queryClient = useQueryClient();
  const invalidateRouter = useInvalidateRouter();

  return async () => {
    await clearSavedData(queryClient);
    await invalidateRouter();
  };
};
