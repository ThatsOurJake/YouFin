import { type MetadataResponse, metadataResponseSchema } from "@yt/shared";

const PLAYLIST_CACHE_KEY_PREFIX = "youfin.playlistMetadataCache.v1::";

const getCacheKey = (sourceUrl: string) =>
  `${PLAYLIST_CACHE_KEY_PREFIX}${sourceUrl}`;

export const readCachedPlaylistMetadata = (sourceUrl: string) => {
  try {
    const cachedValue = localStorage.getItem(getCacheKey(sourceUrl));

    if (!cachedValue) {
      return null;
    }

    return metadataResponseSchema.parse(JSON.parse(cachedValue));
  } catch {
    return null;
  }
};

export const writeCachedPlaylistMetadata = (
  sourceUrl: string,
  metadata: MetadataResponse,
) => {
  try {
    localStorage.setItem(getCacheKey(sourceUrl), JSON.stringify(metadata));
  } catch {
    // Playlist caching is optional when browser storage is unavailable.
  }
};

export const clearCachedPlaylistMetadata = () => {
  try {
    for (let index = localStorage.length - 1; index >= 0; index -= 1) {
      const key = localStorage.key(index);

      if (key?.startsWith(PLAYLIST_CACHE_KEY_PREFIX)) {
        localStorage.removeItem(key);
      }
    }
  } catch {
    // Playlist caching is optional when browser storage is unavailable.
  }
};
