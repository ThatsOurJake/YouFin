import { spawn } from "node:child_process";
import fs from "node:fs/promises";
import os from "node:os";
import {
  errorLogResponseSchema,
  projectSubmissionSchema,
  projectsResponseSchema,
  retryVideoResponseSchema,
  retryVideoRouteParamsSchema,
  submitProjectResponseSchema,
} from "@yt/shared";
import type { Context } from "koa";
import { DEFAULT_DOWNLOAD_ROOT_DIRECTORY } from "../config";
import {
  type JobQueueManager,
  RetryProjectNotFoundError,
  RetryVideoInvalidStatusError,
  RetryVideoNotFoundError,
} from "../services/JobQueueManager";
import { loggerBuilder } from "../utils/logger";

const logger = loggerBuilder({
  location: "JobController"
});

const runCommand = (command: string, args: string[]) =>
  new Promise<void>((resolve, reject) => {
    const process = spawn(command, args, {
      shell: false,
      stdio: "ignore",
    });

    process.on("error", (error) => reject(error));
    process.on("close", (exitCode) => {
      if (exitCode === 0) {
        resolve();
        return;
      }

      reject(new Error(`Command failed with code ${exitCode}`));
    });
  });

const resolveOpenCommand = (folderPath: string) => {
  const platform = os.platform();

  if (platform === "darwin") {
    return {
      command: "open",
      args: [folderPath],
    };
  }

  if (platform === "win32") {
    return {
      command: "explorer",
      args: [folderPath],
    };
  }

  return {
    command: "xdg-open",
    args: [folderPath],
  };
};

export const createSubmitProjectController =
  (queueManager: JobQueueManager) => async (ctx: Context) => {
    const parsedPayload = projectSubmissionSchema.safeParse(ctx.request.body);

    if (!parsedPayload.success) {
      const details = parsedPayload.error.flatten();

      logger.error({
        message: `Failed to parse submit payload - ${details}`,
      });

      ctx.status = 400;
      ctx.body = {
        error: "Invalid project payload",
        details,
      };
      return;
    }

    try {
      const project = await queueManager.submitProject(parsedPayload.data);

      logger.info({
        message: 'Project Submitted',
      });

      logger.debug({
        message: JSON.stringify(parsedPayload.data, null, 2)
      });

      ctx.status = 202;
      ctx.body = submitProjectResponseSchema.parse({
        projectId: project.projectId,
        status: project.status,
      });
    } catch (error) {
      const errorMsg = error instanceof Error ? error.message : "Unknown queue error";

      logger.error({
        message: errorMsg,
        stack: error instanceof Error ? error.stack : undefined,
      });

      ctx.status = 500;
      ctx.body = {
        error: "Failed to queue project",
        details: errorMsg
      };
    }
  };

export const createListProjectsController =
  (queueManager: JobQueueManager) => async (ctx: Context) => {
    ctx.status = 200;
    ctx.body = projectsResponseSchema.parse({
      projects: queueManager.getProjects(),
    });
  };

export const createErrorLogController =
  (queueManager: JobQueueManager) => async (ctx: Context) => {
    const projectId = ctx.params.projectId;
    const videoId = ctx.params.videoId;

    if (!projectId) {
      ctx.status = 400;
      ctx.body = { error: "projectId route parameter is required" };
      return;
    }

    if (!videoId) {
      ctx.status = 400;
      ctx.body = { error: "videoId route parameter is required" };
      return;
    }

    const errorContent = await queueManager.getErrorLogByVideo(
      projectId,
      videoId,
    );

    if (!errorContent) {
      ctx.status = 404;
      ctx.body = { error: "No error log found for this video job" };
      return;
    }

    ctx.status = 200;
    ctx.body = errorLogResponseSchema.parse({
      content: errorContent,
    });
  };

export const createRetryFailedVideoController =
  (queueManager: JobQueueManager) => async (ctx: Context) => {
    const parsedParams = retryVideoRouteParamsSchema.safeParse(ctx.params);

    if (!parsedParams.success) {
      ctx.status = 400;
      ctx.body = {
        error: "Invalid route parameters",
        details: parsedParams.error.flatten(),
      };
      return;
    }

    try {
      const video = await queueManager.retryFailedVideo(
        parsedParams.data.projectId,
        parsedParams.data.videoId,
      );

      ctx.status = 202;
      ctx.body = retryVideoResponseSchema.parse({
        projectId: video.projectId,
        videoId: video.videoId,
        status: video.status,
      });
    } catch (error) {
      if (
        error instanceof RetryProjectNotFoundError ||
        error instanceof RetryVideoNotFoundError
      ) {
        ctx.status = 404;
        ctx.body = {
          error: error.message,
        };
        return;
      }

      if (error instanceof RetryVideoInvalidStatusError) {
        ctx.status = 400;
        ctx.body = {
          error: error.message,
        };
        return;
      }

      const errorMsg = error instanceof Error ? error.message : "Unknown retry error";

      logger.error({
        message: errorMsg,
        stack: error instanceof Error ? error.stack : undefined,
      });

      ctx.status = 500;
      ctx.body = {
        error: "Failed to retry video",
        details: errorMsg,
      };
    }
  };

export const openDownloadFolderController = async (ctx: Context) => {
  try {
    await fs.mkdir(DEFAULT_DOWNLOAD_ROOT_DIRECTORY, { recursive: true });
    const command = resolveOpenCommand(DEFAULT_DOWNLOAD_ROOT_DIRECTORY);
    await runCommand(command.command, command.args);

    ctx.status = 200;
    ctx.body = {
      opened: true,
      folder: DEFAULT_DOWNLOAD_ROOT_DIRECTORY,
    };
  } catch (error) {
    ctx.status = 500;
    ctx.body = {
      error: "Failed to open download folder",
      details:
        error instanceof Error ? error.message : "Unknown folder open error",
    };
  }
};
