import { spawn } from "node:child_process";
import {
  type MetadataResponse,
  type MetadataVideo,
  metadataResponseSchema,
} from "@yt/shared";
import { loggerBuilder } from "../utils/logger";

interface RawYtDlpEntry {
  id?: string;
  webpage_url?: string;
  original_url?: string;
  title?: string;
  description?: string;
  uploader?: string;
  thumbnail?: string;
  duration?: number;
  release_year?: string;
  upload_date?: string;
  season_number?: number;
  episode_number?: number;
}

interface RawYtDlpPayload extends RawYtDlpEntry {
  _type?: string;
  entries?: RawYtDlpEntry[];
  playlist_count?: number;
}

interface SpawnResult {
  exitCode: number;
  stdout: string;
  stderr: string;
}

interface YtDlpOptions {
  cookiesFilePath?: string;
  playlistRange?: {
    start: number;
    end: number;
  };
}

const YT_DLP_BINARY = "yt-dlp";
const PLAYLIST_PAGE_SIZE = 100;

export class CookiesRequiredError extends Error {
  public constructor(message: string) {
    super(message);
    this.name = "CookiesRequiredError";
  }
}

const normalizeUploadDate = (uploadDate?: string) => {
  if (uploadDate?.length !== 8) {
    return undefined;
  }

  const year = uploadDate.slice(0, 4);
  const month = uploadDate.slice(4, 6);
  const day = uploadDate.slice(6, 8);
  return `${year}-${month}-${day}`;
};

const logger = loggerBuilder({
  location: "Ytdlp",
});

const runYtDlp = (
  url: string,
  options?: YtDlpOptions,
): Promise<SpawnResult> =>
  new Promise((resolve, reject) => {
    const args = ["--dump-single-json", "--no-warnings"];

    if (options?.cookiesFilePath) {
      args.push("--cookies", options.cookiesFilePath);
    }

    if (options?.playlistRange) {
      const { start, end } = options.playlistRange;
      args.push("--playlist-items", `${start}-${end}`);
    }

    args.push(url);

    logger.debug({
      message: `Running ytdlp metadata extraction${options?.cookiesFilePath ? " with configured cookies" : ""}`,
    });

    const childProcess = spawn(YT_DLP_BINARY, args, {
      shell: false,
      stdio: ["ignore", "pipe", "pipe"],
    });

    let stdout = "";
    let stderr = "";

    childProcess.stdout.on("data", (chunk: Buffer) => {
      stdout += chunk.toString("utf8");
    });

    childProcess.stderr.on("data", (chunk: Buffer) => {
      stderr += chunk.toString("utf8");
    });

    childProcess.on("error", (error) => {
      reject(error);
    });

    childProcess.on("close", (exitCode) => {
      resolve({
        exitCode: exitCode ?? 1,
        stdout,
        stderr,
      });
    });
  });

const normalizeVideo = (entry: RawYtDlpEntry): MetadataVideo | undefined => {
  const videoId = entry.id?.trim();
  const sourceUrl = entry.webpage_url ?? entry.original_url;
  const title = entry.title?.trim();

  if (!videoId || !sourceUrl || !title) {
    return undefined;
  }

  let releaseYear = Number(entry.release_year);

  if (!releaseYear && entry.upload_date) {
    const year = entry.upload_date.substring(0, 4);
    releaseYear = Number(year);
  }

  return {
    videoId,
    sourceUrl,
    title,
    uploadedAt: normalizeUploadDate(entry.upload_date),
    description: entry.description,
    uploader: entry.uploader,
    thumbnailUrl: entry.thumbnail,
    durationSeconds: entry.duration,
    releaseYear,
    autoSeasonNumber: entry.season_number,
    autoEpisodeNumber: entry.episode_number,
  };
};

const mapPayloadToMetadata = (payload: RawYtDlpPayload): MetadataResponse => {
  const playlistEntries = Array.isArray(payload.entries) ? payload.entries : [];
  const isPlaylist = playlistEntries.length > 0;
  const sourceEntries = isPlaylist ? playlistEntries : [payload];

  const normalizedVideos = sourceEntries
    .map(normalizeVideo)
    .filter((video): video is MetadataVideo => Boolean(video));

  return metadataResponseSchema.parse({
    sourceKind: isPlaylist ? "PLAYLIST" : "SINGLE",
    sourceTitle: payload.title,
    sourceDescription: payload.description,
    videos: normalizedVideos,
  });
};

const parsePayload = (stdout: string): RawYtDlpPayload => {
  try {
    return JSON.parse(stdout) as RawYtDlpPayload;
  } catch {
    throw new Error("Failed to parse yt-dlp metadata response");
  }
};

const hasCookiesRequiredError = (stderr: string) =>
  /age[- ]restricted|sign in to confirm your age|use --cookies|cookies-from-browser|authentication is required/i.test(
    stderr,
  );

const fetchPlaylistEntriesWithPagination = async (
  url: string,
  initialPayload: RawYtDlpPayload,
  options?: Pick<YtDlpOptions, "cookiesFilePath">,
): Promise<RawYtDlpPayload> => {
  const initialEntries = Array.isArray(initialPayload.entries)
    ? initialPayload.entries
    : [];
  const reportedCount = Number(initialPayload.playlist_count);

  logger.info({
    message: `yt-dlp initial playlist entries: ${initialEntries.length}${Number.isFinite(reportedCount) ? `/${reportedCount}` : ""}`,
  });

  if (
    !Number.isFinite(reportedCount) ||
    reportedCount <= 0 ||
    initialEntries.length >= reportedCount
  ) {
    return initialPayload;
  }

  const entriesById = new Map<string, RawYtDlpEntry>();

  for (const entry of initialEntries) {
    if (entry.id) {
      entriesById.set(entry.id, entry);
    }
  }

  for (
    let start = initialEntries.length + 1;
    start <= reportedCount;
    start += PLAYLIST_PAGE_SIZE
  ) {
    const end = Math.min(start + PLAYLIST_PAGE_SIZE - 1, reportedCount);
    const pageResult = await runYtDlp(url, {
      ...options,
      playlistRange: {
        start,
        end,
      },
    });

    if (pageResult.exitCode !== 0) {
      throw new Error(
        pageResult.stderr ||
        `yt-dlp page fetch failed for ${start}-${end} with exit code ${pageResult.exitCode}`,
      );
    }

    const pagePayload = parsePayload(pageResult.stdout);
    let pageEntries = Array.isArray(pagePayload.entries) ? pagePayload.entries : [];

    logger.info({
      message: `yt-dlp playlist page ${start}-${end} returned ${pageEntries.length} entries`,
    });

    if (pageEntries.length === 0 && start > 1) {
      logger.info({
        message: `yt-dlp playlist page ${start}-${end} returned no entries, retrying with 1-${end} to force continuation`,
      });

      const fallbackResult = await runYtDlp(url, {
        ...options,
        playlistRange: {
          start: 1,
          end,
        },
      });

      if (fallbackResult.exitCode !== 0) {
        throw new Error(
          fallbackResult.stderr ||
          `yt-dlp fallback page fetch failed for 1-${end} with exit code ${fallbackResult.exitCode}`,
        );
      }

      const fallbackPayload = parsePayload(fallbackResult.stdout);
      pageEntries = Array.isArray(fallbackPayload.entries)
        ? fallbackPayload.entries
        : [];

      logger.info({
        message: `yt-dlp playlist fallback page 1-${end} returned ${pageEntries.length} entries`,
      });
    }

    for (const entry of pageEntries) {
      if (entry.id && !entriesById.has(entry.id)) {
        entriesById.set(entry.id, entry);
      }
    }
  }

  const mergedEntries = [...entriesById.values()];

  logger.info({
    message: `yt-dlp playlist total unique entries after pagination: ${mergedEntries.length}/${reportedCount}`,
  });

  return {
    ...initialPayload,
    entries: mergedEntries,
  };
};

export const fetchMetadataFromYtDlp = async (
  url: string,
  options?: Pick<YtDlpOptions, "cookiesFilePath">,
): Promise<MetadataResponse> => {
  const result = await runYtDlp(url, options);

  if (result.exitCode !== 0) {
    const message = result.stderr || `yt-dlp failed with exit code ${result.exitCode}`;
    if (hasCookiesRequiredError(message)) {
      throw new CookiesRequiredError(message);
    }

    throw new Error(message);
  }

  const parsedPayload = parsePayload(result.stdout);

  const payloadWithPagination = Array.isArray(parsedPayload.entries)
    ? await fetchPlaylistEntriesWithPagination(url, parsedPayload, options)
    : parsedPayload;

  const metadata = mapPayloadToMetadata(payloadWithPagination);

  logger.info({
    message: `Metadata extraction completed with ${metadata.videos.length} videos`,
  });

  return metadata;
};
