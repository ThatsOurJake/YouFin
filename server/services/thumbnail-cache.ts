import { setTimeout as delay } from "node:timers/promises";

const THUMBNAIL_CACHE_TTL_MS = 60 * 60 * 1000;
const THUMBNAIL_FETCH_RETRY_DELAY_MS = 300;
const THUMBNAIL_FETCH_MAX_ATTEMPTS = 2;

interface CachedThumbnail {
  contentType: string;
  buffer: Buffer;
  expiresAt: number;
}

const thumbnailCache = new Map<string, CachedThumbnail>();

const pruneExpiredEntries = () => {
  const now = Date.now();

  for (const [cacheKey, cached] of thumbnailCache.entries()) {
    if (cached.expiresAt <= now) {
      thumbnailCache.delete(cacheKey);
    }
  }
};

const assertValidThumbnailUrl = (url: string) => {
  const parsedUrl = new URL(url);
  const isHttp = parsedUrl.protocol === "http:" || parsedUrl.protocol === "https:";

  if (!isHttp) {
    throw new Error("Thumbnail URL must use http or https");
  }
};

const fetchThumbnail = async (url: string) => {
  let attempt = 0;

  while (attempt < THUMBNAIL_FETCH_MAX_ATTEMPTS) {
    attempt += 1;

    const response = await fetch(url);

    if (response.ok) {
      const arrayBuffer = await response.arrayBuffer();
      return {
        buffer: Buffer.from(arrayBuffer),
        contentType: response.headers.get("content-type") ?? "image/jpeg",
      };
    }

    if (attempt >= THUMBNAIL_FETCH_MAX_ATTEMPTS) {
      throw new Error(`Thumbnail fetch failed: HTTP ${response.status}`);
    }

    await delay(THUMBNAIL_FETCH_RETRY_DELAY_MS);
  }

  throw new Error("Thumbnail fetch failed");
};

export const getCachedThumbnail = async (url: string) => {
  assertValidThumbnailUrl(url);
  pruneExpiredEntries();

  const current = thumbnailCache.get(url);

  if (current && current.expiresAt > Date.now()) {
    return {
      buffer: current.buffer,
      contentType: current.contentType,
      cacheHit: true,
    };
  }

  const fetched = await fetchThumbnail(url);
  thumbnailCache.set(url, {
    contentType: fetched.contentType,
    buffer: fetched.buffer,
    expiresAt: Date.now() + THUMBNAIL_CACHE_TTL_MS,
  });

  return {
    ...fetched,
    cacheHit: false,
  };
};
