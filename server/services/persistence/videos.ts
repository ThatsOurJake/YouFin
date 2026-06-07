import path from "node:path";
import type { VideoJob } from "@yt/shared";
import { VIDEO_JOBS_DIRECTORY } from "../../config";
import { loggerBuilder } from "../../utils/logger";
import {
  MESSAGEPACK_FILE_EXTENSION,
  readDirectorySafely,
  readMessagePackFile,
  writeMessagePackFile,
} from "./io";
import { parseVideoFromPersistedFile } from "./sanitize";

const logger = loggerBuilder({
  location: "Persistence",
});

export const getVideoJobFilePath = (videoId: string) =>
  path.join(VIDEO_JOBS_DIRECTORY, `${videoId}${MESSAGEPACK_FILE_EXTENSION}`);

export const persistVideoJob = async (videoJob: VideoJob) => {
  const filePath = getVideoJobFilePath(videoJob.videoId);
  await writeMessagePackFile(filePath, videoJob);

  logger.debug({
    message: `Persisted video job: "${videoJob.videoId}"`,
  });
};

export const loadAllPersistedVideoJobs = async (): Promise<VideoJob[]> => {
  const fileNames = await readDirectorySafely(VIDEO_JOBS_DIRECTORY);
  const videoFiles = fileNames.filter((fileName) =>
    fileName.endsWith(MESSAGEPACK_FILE_EXTENSION),
  );
  const loadedVideos: VideoJob[] = [];

  logger.info({
    message: `Loading persisted videos from "${VIDEO_JOBS_DIRECTORY}" (${videoFiles.length} files).`,
  });

  for (const videoFile of videoFiles) {
    try {
      const videoPath = path.join(VIDEO_JOBS_DIRECTORY, videoFile);
      const decoded = await readMessagePackFile(videoPath);
      const videoJob = parseVideoFromPersistedFile(videoFile, decoded);

      if (videoJob) {
        loadedVideos.push(videoJob);
      }
    } catch (error) {
      logger.warn({
        message: `Failed to read persisted video file "${videoFile}": ${error instanceof Error ? error.message : "Unknown read error"}`,
      });
    }
  }
  return loadedVideos;
};

export const groupVideoJobsByProjectId = (videos: VideoJob[]) => {
  const videosByProjectId = new Map<string, VideoJob[]>();

  for (const video of videos) {
    const currentList = videosByProjectId.get(video.projectId) ?? [];
    currentList.push(video);
    videosByProjectId.set(video.projectId, currentList);
  }

  return videosByProjectId;
};
