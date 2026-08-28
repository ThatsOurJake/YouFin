import type { ProjectSubmission } from "@yt/shared";

const PLAYLIST_CACHE_KEY_PREFIX = "youfin.playlistCache.v1::";

interface CachedPlaylistDraft {
  draft: ProjectSubmission;
  unsortedVideoIds: string[];
}

const getCacheKey = (sourceUrl: string) =>
  `${PLAYLIST_CACHE_KEY_PREFIX}${sourceUrl}`;

export const readCachedPlaylistDraft = (sourceUrl: string) => {
  try {
    const cachedValue = sessionStorage.getItem(getCacheKey(sourceUrl));

    if (!cachedValue) {
      return null;
    }

    const cachedDraft = JSON.parse(cachedValue) as CachedPlaylistDraft;

    return {
      draft: cachedDraft.draft,
      unsortedVideoIds: new Set(cachedDraft.unsortedVideoIds),
    };
  } catch {
    return null;
  }
};

export const writeCachedPlaylistDraft = (
  sourceUrl: string,
  draft: ProjectSubmission,
  unsortedVideoIds: Set<string>,
) => {
  try {
    const cachedDraft: CachedPlaylistDraft = {
      draft,
      unsortedVideoIds: [...unsortedVideoIds],
    };

    sessionStorage.setItem(getCacheKey(sourceUrl), JSON.stringify(cachedDraft));
  } catch {
    // Draft caching is optional when browser storage is unavailable.
  }
};

export const clearCachedPlaylistDraft = (sourceUrl: string) => {
  try {
    sessionStorage.removeItem(getCacheKey(sourceUrl));
  } catch {
    // Draft caching is optional when browser storage is unavailable.
  }
};
