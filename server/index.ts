import cors from "@koa/cors";
import Router from "@koa/router";
import Koa from "koa";
import bodyParser from "koa-bodyparser";
import {
  createErrorLogController,
  createListProjectsController,
  createSubmitProjectController,
  openDownloadFolderController,
} from "./api/job-controller";
import {
  metadataController,
  thumbnailProxyController,
} from "./api/metadata-controller";
import { API_PORT } from "./config";
import { JobQueueManager } from "./services/JobQueueManager";
import { getAppDirectory } from "./utils/app-directory";
import { loggerBuilder } from "./utils/logger";

const apiLogger = loggerBuilder({
  location: "API",
});

const serverLogger = loggerBuilder({
  location: "Server",
});

const ignorePathsForLogging = [/projects/];

const createServer = async () => {
  const app = new Koa();
  const router = new Router({ prefix: "/api" });
  const queueManager = new JobQueueManager();

  await queueManager.initialize();

  router.use(async (ctx, next) => {
    const { path } = ctx;
    const then = Date.now();
    const shouldIgnore = ignorePathsForLogging.find((x) => path.match(x));

    if (shouldIgnore) {
      return next();
    }

    apiLogger.info({
      message: `(Incoming) | Path: ${path}`,
    });

    await next();

    const elapsed = Date.now() - then;

    apiLogger.info({
      message: `(Outgoing) | Path: ${path} | status: ${ctx.status} | took: ${elapsed}ms`,
    });
  });

  router.post("/metadata", metadataController);
  router.get("/thumbnail", thumbnailProxyController);
  router.post("/submit", createSubmitProjectController(queueManager));
  router.get("/projects", createListProjectsController(queueManager));
  router.get(
    "/projects/:projectId/errors/:videoId",
    createErrorLogController(queueManager),
  );
  router.post("/download-folder", openDownloadFolderController);

  app.use(cors());
  app.use(bodyParser({ jsonLimit: "2mb" }));
  app.use(router.routes());
  app.use(router.allowedMethods());

  app.listen(API_PORT, () => {
    serverLogger.info({
      message: `Server listening on http://localhost:${API_PORT}`,
    });

    serverLogger.info({
      message: `Data is stored at "${getAppDirectory()}"`,
    });
  });
};

void createServer();
