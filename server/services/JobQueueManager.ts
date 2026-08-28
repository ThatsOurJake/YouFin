import { randomUUID } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { Worker } from "node:worker_threads";
import {
  buildVideoArtifactPlan,
  MAX_WORKER_CONCURRENCY,
  type ProjectJob,
  type ProjectSubmission,
  projectJobSchema,
  projectSubmissionSchema,
  QUEUE_POLL_INTERVAL_MS,
  type VideoJob,
} from "@yt/shared";
import {
  DEFAULT_DOWNLOAD_ROOT_DIRECTORY,
  ERROR_LOG_DIRECTORY,
} from "../config";
import { loggerBuilder } from "../utils/logger";
import type {
  DownloadWorkerMessage,
  DownloadWorkerPayload,
} from "../workers/worker-messages";
import { nowIso, toProjectStatus } from "./job-queue/project-state";
import { restoreQueueStateFromDisk } from "./job-queue/restore-state";
import {
  ensureRuntimeDirectories,
  groupVideoJobsByProjectId,
  loadAllPersistedVideoJobs,
  loadPersistedProjectRecords,
  persistProjectJob,
  persistVideoJob,
  readErrorLog,
  readErrorLogByFileName,
} from "./persistence";
import { getCachedThumbnail } from "./thumbnail-cache";
import { getConfiguredCookiesPath } from "./cookies";

interface QueueItem {
  projectId: string;
  videoId: string;
}

export class RetryProjectNotFoundError extends Error {
  constructor(projectId: string) {
    super(`Project not found: ${projectId}`);
  }
}

export class RetryVideoNotFoundError extends Error {
  constructor(projectId: string, videoId: string) {
    super(`Video not found in project: ${projectId}/${videoId}`);
  }
}

export class RetryVideoInvalidStatusError extends Error {
  constructor(videoId: string, status: VideoJob["status"]) {
    super(`Only FAILED videos can be retried. ${videoId} is ${status}`);
  }
}

const logger = loggerBuilder({
  location: "JobQueueManager",
});

const posixRelativeToAbsolute = (rootPath: string, posixRelativePath: string) =>
  path.join(rootPath, ...posixRelativePath.split("/"));

export class JobQueueManager {
  private readonly projects = new Map<string, ProjectJob>();
  private readonly pendingQueue: QueueItem[] = [];
  private readonly activeWorkers = new Map<string, Worker>();
  private isQueuePumpActive = false;

  private readonly workerScriptUrl = import.meta.url.endsWith(".ts")
    ? new URL("../workers/downloader-worker.ts", import.meta.url)
    : new URL("../workers/downloader-worker.js", import.meta.url);

  private readonly workerExecArgs = import.meta.url.endsWith(".ts")
    ? ["--import", "tsx"]
    : undefined;

  public initialize = async () => {
    logger.info({
      message: `Initiating Queue`,
    });

    await ensureRuntimeDirectories();
    await this.restoreQueueStateFromDisk();

    setInterval(() => {
      void this.pumpQueue();
    }, QUEUE_POLL_INTERVAL_MS);

    await this.pumpQueue();
  };

  public getProjects = () =>
    [...this.projects.values()].sort((leftProject, rightProject) =>
      rightProject.createdAt.localeCompare(leftProject.createdAt),
    );

  public submitProject = async (
    projectPayload: ProjectSubmission,
  ): Promise<ProjectJob> => {
    const validatedPayload = projectSubmissionSchema.parse(projectPayload);
    const projectId = validatedPayload.projectId ?? randomUUID();
    const createdAt = nowIso();

    const videoJobs: VideoJob[] = validatedPayload.videos.map((video) => {
      const plan = buildVideoArtifactPlan(validatedPayload, video);

      return {
        ...video,
        projectId,
        status: "QUEUED",
        outputTemplateRelativePath: plan.outputTemplateRelativePath,
        nfoRelativePath: plan.nfoRelativePath,
        thumbnailRelativePath: plan.thumbnailRelativePath,
      };
    });

    logger.debug({
      message: `Incoming job with "${videoJobs.length}" videos`,
    });

    const project = projectJobSchema.parse({
      projectId,
      sourceUrl: validatedPayload.sourceUrl,
      sourceKind: validatedPayload.sourceKind,
      treatmentMode: validatedPayload.treatmentMode,
      includeThumbnails: validatedPayload.includeThumbnails,
      seriesDetails: validatedPayload.seriesDetails,
      status: "QUEUED",
      createdAt,
      updatedAt: createdAt,
      videos: videoJobs,
    });

    this.projects.set(project.projectId, project);
    await persistProjectJob(project);

    for (const video of project.videos) {
      await persistVideoJob(video);
      this.enqueueVideo(project.projectId, video.videoId);
    }

    await this.pumpQueue();

    return project;
  };

  public getErrorLogByVideo = async (projectId: string, videoId: string) => {
    const project = this.projects.get(projectId);
    const video = project?.videos.find(
      (candidate) => candidate.videoId === videoId,
    );

    if (video?.errorLogFile) {
      const fromFileName = await readErrorLogByFileName(video.errorLogFile);

      if (fromFileName) {
        return fromFileName;
      }
    }

    return readErrorLog(videoId);
  };

  public retryFailedVideo = async (projectId: string, videoId: string) => {
    const project = this.projects.get(projectId);

    if (!project) {
      throw new RetryProjectNotFoundError(projectId);
    }

    const video = project.videos.find((candidate) => candidate.videoId === videoId);

    if (!video) {
      throw new RetryVideoNotFoundError(projectId, videoId);
    }

    if (video.status !== "FAILED") {
      throw new RetryVideoInvalidStatusError(videoId, video.status);
    }

    video.status = "QUEUED";
    video.failureReason = undefined;
    video.errorLogFile = undefined;
    video.startedAt = undefined;
    video.completedAt = undefined;
    video.outputRelativePath = undefined;

    project.status = toProjectStatus(project);
    project.updatedAt = nowIso();

    await persistVideoJob(video);
    await persistProjectJob(project);

    this.enqueueVideo(projectId, videoId);
    await this.pumpQueue();

    return video;
  };

  private persistUnexpectedWorkerErrorLog = async (
    videoId: string,
    failureReason: string,
    stack?: string,
  ) => {
    const errorLogFileName = `${videoId}.err`;
    const errorLogPath = path.join(ERROR_LOG_DIRECTORY, errorLogFileName);
    const lines = [
      `[JobQueueManager] Unexpected worker failure`,
      `VideoId: ${videoId}`,
      `Error: ${failureReason}`,
      `OccurredAt: ${nowIso()}`,
      "",
    ];

    if (stack) {
      lines.push(stack);
    }

    await fs.mkdir(path.dirname(errorLogPath), { recursive: true });
    await fs.writeFile(errorLogPath, lines.join("\n"), "utf8");

    return errorLogFileName;
  };

  private writeThumbnailSidecar = async (
    project: ProjectJob,
    video: VideoJob,
  ) => {
    if (
      !project.includeThumbnails ||
      !video.thumbnailRelativePath ||
      !video.thumbnailUrl
    ) {
      return;
    }

    const thumbnail = await getCachedThumbnail(video.thumbnailUrl);
    const thumbnailPath = posixRelativeToAbsolute(
      DEFAULT_DOWNLOAD_ROOT_DIRECTORY,
      video.thumbnailRelativePath,
    );

    await fs.mkdir(path.dirname(thumbnailPath), { recursive: true });
    await fs.writeFile(thumbnailPath, thumbnail.buffer);
  };

  private restoreQueueStateFromDisk = async () => {
    const persistedProjectRecords = await loadPersistedProjectRecords();
    const allPersistedVideos = await loadAllPersistedVideoJobs();
    const videosByProjectId = groupVideoJobsByProjectId(allPersistedVideos);

    await restoreQueueStateFromDisk({
      persistedProjectRecords,
      persistedVideosByProjectId: videosByProjectId,
      persistProjectJob,
      persistVideoJob,
      setProject: (project) => {
        this.projects.set(project.projectId, project);
      },
      enqueueVideo: this.enqueueVideo,
    });
  };

  private enqueueVideo = (projectId: string, videoId: string) => {
    const alreadyQueued = this.pendingQueue.some(
      (queuedItem) =>
        queuedItem.projectId === projectId && queuedItem.videoId === videoId,
    );

    if (!alreadyQueued) {
      this.pendingQueue.push({ projectId, videoId });
    }
  };

  private pumpQueue = async () => {
    if (this.isQueuePumpActive) {
      return;
    }

    this.isQueuePumpActive = true;

    try {
      while (
        this.activeWorkers.size < MAX_WORKER_CONCURRENCY &&
        this.pendingQueue.length > 0
      ) {
        const nextQueueItem = this.pendingQueue.shift();

        if (!nextQueueItem) {
          break;
        }

        const project = this.projects.get(nextQueueItem.projectId);

        if (!project) {
          continue;
        }

        const video = project.videos.find(
          (candidate) => candidate.videoId === nextQueueItem.videoId,
        );

        if (video?.status !== "QUEUED") {
          continue;
        }

        await this.startWorker(project.projectId, video.videoId);
      }
    } finally {
      this.isQueuePumpActive = false;
    }
  };

  private startWorker = async (projectId: string, videoId: string) => {
    const project = this.projects.get(projectId);

    if (!project) {
      return;
    }

    const video = project.videos.find(
      (candidate) => candidate.videoId === videoId,
    );

    if (!video) {
      return;
    }

    const startedAt = nowIso();
    video.status = "PROCESSING";
    video.startedAt = startedAt;
    video.failureReason = undefined;
    video.errorLogFile = undefined;
    project.status = "PROCESSING";
    project.updatedAt = startedAt;

    await persistVideoJob(video);
    await persistProjectJob(project);

    const cookiesFilePath = await getConfiguredCookiesPath();

    const workerPayload: DownloadWorkerPayload = {
      downloadRoot: DEFAULT_DOWNLOAD_ROOT_DIRECTORY,
      errorLogDirectory: ERROR_LOG_DIRECTORY,
      includeThumbnails: project.includeThumbnails,
      videoJob: video,
      ...(cookiesFilePath ? { cookiesFilePath } : {}),
      ...(project.seriesDetails
        ? {
          seriesDetails: project.seriesDetails,
        }
        : {}),
    };

    const worker = new Worker(this.workerScriptUrl, {
      workerData: workerPayload,
      execArgv: this.workerExecArgs,
    });

    this.activeWorkers.set(video.videoId, worker);

    worker.on("message", (message: DownloadWorkerMessage) => {
      void this.handleWorkerMessage(projectId, message);
    });

    worker.on("error", (error) => {
      void this.handleUnexpectedWorkerError(projectId, video.videoId, error);
    });

    worker.on("exit", (exitCode) => {
      if (exitCode !== 0 && this.activeWorkers.has(video.videoId)) {
        void this.handleUnexpectedWorkerError(
          projectId,
          video.videoId,
          `Worker exited with code ${exitCode}`,
        );
      }
    });
  };

  private handleWorkerMessage = async (
    projectId: string,
    message: DownloadWorkerMessage,
  ) => {
    this.activeWorkers.delete(message.videoId);

    const project = this.projects.get(projectId);

    if (!project) {
      await this.pumpQueue();
      return;
    }

    const video = project.videos.find(
      (candidate) => candidate.videoId === message.videoId,
    );

    if (!video) {
      await this.pumpQueue();
      return;
    }

    const completedAt = nowIso();

    logger.debug({
      message: `Worker message: ${JSON.stringify(message, null, 2)}`,
    });

    if (message.type === "COMPLETE") {
      video.status = "COMPLETE";
      video.completedAt = completedAt;
      video.outputRelativePath = message.outputRelativePath;
      video.nfoRelativePath = message.nfoRelativePath;
      video.thumbnailRelativePath = message.thumbnailRelativePath;
      await this.writeThumbnailSidecar(project, video);
    } else {
      video.status = "FAILED";
      video.completedAt = completedAt;
      video.failureReason = message.failureReason;
      video.errorLogFile = message.errorLogFile;
    }

    project.status = toProjectStatus(project);
    project.updatedAt = completedAt;

    await persistVideoJob(video);
    await persistProjectJob(project);
    await this.pumpQueue();
  };

  private handleUnexpectedWorkerError = async (
    projectId: string,
    videoId: string,
    failure: string | Error,
  ) => {
    this.activeWorkers.delete(videoId);

    const failureReason =
      typeof failure === "string" ? failure : failure.message;
    const stack = failure instanceof Error ? failure.stack : undefined;

    const project = this.projects.get(projectId);

    if (!project) {
      await this.pumpQueue();
      return;
    }

    const video = project.videos.find(
      (candidate) => candidate.videoId === videoId,
    );

    if (!video) {
      await this.pumpQueue();
      return;
    }

    logger.error({
      message: `Worker failed: ${video.videoId} - ${failureReason}`,
      ...(stack
        ? {
          stack,
        }
        : {}),
    });

    const errorLogFile = await this.persistUnexpectedWorkerErrorLog(
      video.videoId,
      failureReason,
      stack,
    );

    video.status = "FAILED";
    video.failureReason = failureReason;
    video.errorLogFile = errorLogFile;
    video.completedAt = nowIso();
    project.status = toProjectStatus(project);
    project.updatedAt = nowIso();

    await persistVideoJob(video);
    await persistProjectJob(project);
    await this.pumpQueue();
  };
}
