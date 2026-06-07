import type { ProjectJob, VideoJob } from "@yt/shared";
import { loggerBuilder } from "../../utils/logger";
import type { PersistedProjectRecord } from "../persistence/sanitize";
import {
  deriveProjectFromVideos,
  nowIso,
  toProjectStatus,
  withRecoveredVideoStatus,
} from "./project-state";

const logger = loggerBuilder({
  location: "JobQueueManager",
});

const mergeProjectVideos = (
  projectRecord: PersistedProjectRecord,
  persistedVideosByProjectId: Map<string, VideoJob[]>,
): VideoJob[] => {
  const projectId = projectRecord.projectId;

  if (!projectId) {
    return [];
  }

  const videosFromDisk = persistedVideosByProjectId.get(projectId) ?? [];

  if (!projectRecord.parsedProject) {
    return videosFromDisk.map(withRecoveredVideoStatus);
  }

  const videosById = new Map<string, VideoJob>();

  for (const projectVideo of projectRecord.parsedProject.videos) {
    videosById.set(
      projectVideo.videoId,
      withRecoveredVideoStatus(projectVideo),
    );
  }

  for (const diskVideo of videosFromDisk) {
    videosById.set(diskVideo.videoId, withRecoveredVideoStatus(diskVideo));
  }

  return [...videosById.values()];
};

const restoreProjectFromRecord = (
  projectRecord: PersistedProjectRecord,
  persistedVideosByProjectId: Map<string, VideoJob[]>,
): ProjectJob | undefined => {
  const projectId = projectRecord.projectId;

  if (!projectId) {
    logger.warn({
      message: `Skipping persisted project file "${projectRecord.fileName}" because no projectId could be recovered.`,
    });
    return undefined;
  }

  console.log(projectRecord, persistedVideosByProjectId);

  const restoredVideos = mergeProjectVideos(
    projectRecord,
    persistedVideosByProjectId,
  );

  if (restoredVideos.length === 0) {
    logger.warn({
      message: `Skipping persisted project "${projectId}" because no valid videos were recovered.`,
    });
    return undefined;
  }

  const baseProject = projectRecord.parsedProject
    ? {
      ...projectRecord.parsedProject,
      videos: restoredVideos,
    }
    : deriveProjectFromVideos(projectId, restoredVideos);

  const restoredProject = {
    ...baseProject,
    updatedAt: nowIso(),
  };

  restoredProject.status = toProjectStatus(restoredProject);
  return restoredProject;
};

interface RestoreQueueStateParams {
  persistedProjectRecords: PersistedProjectRecord[];
  persistedVideosByProjectId: Map<string, VideoJob[]>;
  persistProjectJob: (project: ProjectJob) => Promise<void>;
  persistVideoJob: (video: VideoJob) => Promise<void>;
  setProject: (project: ProjectJob) => void;
  enqueueVideo: (projectId: string, videoId: string) => void;
}

export const restoreQueueStateFromDisk = async ({
  persistedProjectRecords,
  persistedVideosByProjectId,
  persistProjectJob,
  persistVideoJob,
  setProject,
  enqueueVideo,
}: RestoreQueueStateParams) => {
  for (const projectRecord of persistedProjectRecords) {
    const restoredProject = restoreProjectFromRecord(
      projectRecord,
      persistedVideosByProjectId,
    );

    if (!restoredProject) {
      continue;
    }

    setProject(restoredProject);
    await persistProjectJob(restoredProject);

    for (const restoredVideo of restoredProject.videos) {
      await persistVideoJob(restoredVideo);

      if (restoredVideo.status === "QUEUED") {
        enqueueVideo(restoredProject.projectId, restoredVideo.videoId);
      }
    }

    persistedVideosByProjectId.delete(restoredProject.projectId);
  }

  for (const [
    projectId,
    projectVideos,
  ] of persistedVideosByProjectId.entries()) {
    if (projectVideos.length === 0) {
      continue;
    }

    logger.warn({
      message: `Project file missing or invalid for "${projectId}". Reconstructing project from persisted video jobs.`,
    });

    const reconstructedProject = deriveProjectFromVideos(
      projectId,
      projectVideos.map(withRecoveredVideoStatus),
    );

    setProject(reconstructedProject);
    await persistProjectJob(reconstructedProject);

    for (const restoredVideo of reconstructedProject.videos) {
      await persistVideoJob(restoredVideo);

      if (restoredVideo.status === "QUEUED") {
        enqueueVideo(projectId, restoredVideo.videoId);
      }
    }
  }
};
