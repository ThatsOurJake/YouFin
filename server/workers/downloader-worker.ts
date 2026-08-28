import { spawn } from "node:child_process";
import fs from "node:fs/promises";
import path from "node:path";
import { parentPort, workerData } from "node:worker_threads";
import {
  buildSeasonNfo,
  buildSeasonNfoRelativePath,
  buildSeriesNfoRelativePath,
  buildTvShowNfo,
  buildVideoNfo,
} from "@yt/shared";
import { loggerBuilder } from "../utils/logger";
import type {
  DownloadWorkerCompletedMessage,
  DownloadWorkerFailedMessage,
  DownloadWorkerPayload,
} from "./worker-messages";

const YT_DLP_BINARY = "yt-dlp";
const OUTPUT_TEMPLATE_MARKER = ".%(ext)s";
const BEST_MP4_FORMAT_SELECTOR =
  "bv*[ext=mp4]+ba[ext=m4a]/b[ext=mp4]/bv*+ba/b";

const logger = loggerBuilder({ location: "DownloadWorker" });

const ensureParentDirectory = async (filePath: string) => {
  const directoryPath = path.dirname(filePath);
  await fs.mkdir(directoryPath, { recursive: true });
};

const posixRelativeToAbsolute = (rootPath: string, posixRelativePath: string) =>
  path.join(rootPath, ...posixRelativePath.split("/"));

interface SpawnResult {
  exitCode: number;
  stderr: string;
}

const runYtDlpDownload = (
  outputTemplatePath: string,
  sourceUrl: string,
  cookiesFilePath?: string,
): Promise<SpawnResult> =>
  new Promise((resolve, reject) => {
    const args = [
      "--newline",
      "--no-progress",
      "--format",
      BEST_MP4_FORMAT_SELECTOR,
      "--merge-output-format",
      "mp4",
      ...(cookiesFilePath ? ["--cookies", cookiesFilePath] : []),
      "-o",
      outputTemplatePath,
      sourceUrl,
    ];

    logger.debug({
      message: `ytdlp download${cookiesFilePath ? " with configured cookies" : ""}: ${sourceUrl}`,
    });

    const childProcess = spawn(YT_DLP_BINARY, args, {
      shell: false,
      stdio: ["ignore", "ignore", "pipe"],
    });

    let stderr = "";

    childProcess.stderr.on("data", (chunk: Buffer) => {
      stderr += chunk.toString("utf8");
    });

    childProcess.on("error", (error) => reject(error));

    childProcess.on("close", (exitCode) => {
      resolve({
        exitCode: exitCode ?? 1,
        stderr,
      });
    });
  });

const findOutputPath = async (outputTemplatePath: string) => {
  const directoryPath = path.dirname(outputTemplatePath);
  const templateName = path.basename(outputTemplatePath);
  const baseName = templateName.replace(OUTPUT_TEMPLATE_MARKER, "");
  const directoryEntries = await fs.readdir(directoryPath);

  const foundName = directoryEntries.find(
    (entryName) =>
      entryName.startsWith(`${baseName}.`) &&
      !entryName.endsWith(".part") &&
      !entryName.endsWith(".ytdl"),
  );

  if (!foundName) {
    throw new Error("Download completed but output file could not be located");
  }

  return path.join(directoryPath, foundName);
};

const normalizePathToPosix = (absolutePath: string, rootPath: string) =>
  path.relative(rootPath, absolutePath).split(path.sep).join("/");

const writeSeriesLevelNfoIfNeeded = async (payload: DownloadWorkerPayload) => {
  if (!payload.seriesDetails || payload.videoJob.videoKind !== "EPISODE") {
    return;
  }

  const tvShowNfo = buildTvShowNfo({ seriesDetails: payload.seriesDetails });

  if (tvShowNfo) {
    const tvShowNfoRelativePath = buildSeriesNfoRelativePath(
      payload.seriesDetails.title,
      payload.seriesDetails.year,
    );
    const tvShowNfoAbsolutePath = posixRelativeToAbsolute(
      payload.downloadRoot,
      tvShowNfoRelativePath,
    );

    await ensureParentDirectory(tvShowNfoAbsolutePath);
    await fs.writeFile(tvShowNfoAbsolutePath, tvShowNfo, "utf8");

    logger.debug({
      message: `Wrote TvShow Nfo for: ${payload.seriesDetails.title} @ "${tvShowNfoAbsolutePath}"`,
    });
  }

  const seasonNumber = payload.videoJob.episodeDetails.seasonNumber;
  const seasonName = payload.seriesDetails.seasonNames?.[seasonNumber.toString()] ??
    payload.seriesDetails.seasonName;
  const seasonDescription = payload.seriesDetails.seasonDescriptions?.[
    seasonNumber.toString()
  ];
  const seasonNfoRelativePath = buildSeasonNfoRelativePath(
    payload.seriesDetails.title,
    seasonNumber,
    payload.seriesDetails.year,
    payload.seriesDetails.seasonFolderNames?.[seasonNumber.toString()],
  );
  const seasonNfoAbsolutePath = posixRelativeToAbsolute(
    payload.downloadRoot,
    seasonNfoRelativePath,
  );

  await ensureParentDirectory(seasonNfoAbsolutePath);
  await fs.writeFile(
    seasonNfoAbsolutePath,
    buildSeasonNfo(seasonNumber, seasonName, seasonDescription),
    "utf8",
  );

  logger.debug({
    message: `Wrote Season Nfo for: ${payload.seriesDetails.title} @ "${seasonNfoAbsolutePath}"`,
  });
};

const runWorker = async () => {
  if (!parentPort) {
    throw new Error("downloaderWorker must run inside a Worker thread");
  }

  const payload = workerData as DownloadWorkerPayload;

  logger.info({
    message: `Processing ${payload.videoJob.videoId}`,
  });

  const outputTemplateAbsolutePath = posixRelativeToAbsolute(
    payload.downloadRoot,
    payload.videoJob.outputTemplateRelativePath,
  );
  const nfoAbsolutePath = posixRelativeToAbsolute(
    payload.downloadRoot,
    payload.videoJob.nfoRelativePath,
  );

  try {
    await ensureParentDirectory(outputTemplateAbsolutePath);
    const commandResult = await runYtDlpDownload(
      outputTemplateAbsolutePath,
      payload.videoJob.sourceUrl,
      payload.cookiesFilePath,
    );

    if (commandResult.exitCode !== 0) {
      throw new Error(
        commandResult.stderr ||
        `yt-dlp exited with code ${commandResult.exitCode}`,
      );
    }

    const outputAbsolutePath = await findOutputPath(outputTemplateAbsolutePath);
    const outputRelativePath = normalizePathToPosix(
      outputAbsolutePath,
      payload.downloadRoot,
    );

    const videoNfoContent = buildVideoNfo(payload.videoJob);
    await ensureParentDirectory(nfoAbsolutePath);
    await fs.writeFile(nfoAbsolutePath, videoNfoContent, "utf8");

    await writeSeriesLevelNfoIfNeeded(payload);

    const completedMessage: DownloadWorkerCompletedMessage = {
      type: "COMPLETE",
      videoId: payload.videoJob.videoId,
      outputRelativePath,
      nfoRelativePath: payload.videoJob.nfoRelativePath,
      ...(payload.videoJob.thumbnailRelativePath
        ? {
          thumbnailRelativePath: payload.videoJob.thumbnailRelativePath,
        }
        : {}),
    };

    logger.info({
      message: `Completed ${payload.videoJob.videoId}`,
    });

    parentPort.postMessage(completedMessage);
  } catch (error) {
    const { videoJob } = payload;

    const failureReason =
      error instanceof Error ? error.message : "Unknown worker failure";
    const errorLogFileName = `${videoJob.videoId}.err`;
    const errorLogAbsolutePath = path.join(
      payload.errorLogDirectory,
      errorLogFileName,
    );

    logger.error(
      {
        message: `VideoId: ${videoJob.videoId}\nSource Url: ${videoJob.sourceUrl}\nError: ${failureReason}`,
        stack: error instanceof Error && error.stack ? error.stack : "",
      },
      {
        logToFilePath: errorLogAbsolutePath,
      },
    );

    const failedMessage: DownloadWorkerFailedMessage = {
      type: "FAILED",
      videoId: payload.videoJob.videoId,
      failureReason,
      errorLogFile: errorLogFileName,
    };

    parentPort.postMessage(failedMessage);
  }
};

void runWorker();
