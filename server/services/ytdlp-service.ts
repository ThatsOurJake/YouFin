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
}

interface SpawnResult {
  exitCode: number;
  stdout: string;
  stderr: string;
}

const YT_DLP_BINARY = "yt-dlp";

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

const runYtDlp = (url: string): Promise<SpawnResult> =>
  new Promise((resolve, reject) => {
    const args = ["--dump-single-json", "--no-warnings", url];

    logger.debug({
      message: `Running ytdlp with args: ${args}`,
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

export const fetchMetadataFromYtDlp = async (
  url: string,
): Promise<MetadataResponse> => {
  const result = await runYtDlp(url);

  if (result.exitCode !== 0) {
    throw new Error(
      result.stderr || `yt-dlp failed with exit code ${result.exitCode}`,
    );
  }

  let parsedPayload: RawYtDlpPayload;

  try {
    parsedPayload = JSON.parse(result.stdout) as RawYtDlpPayload;
  } catch {
    throw new Error("Failed to parse yt-dlp metadata response");
  }

  return mapPayloadToMetadata(parsedPayload);
};
