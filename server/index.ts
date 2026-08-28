import path from "node:path";
import { fileURLToPath } from "node:url";
import cors from "@koa/cors";
import Router from "@koa/router";
import Koa from "koa";
import bodyParser from "koa-bodyparser";
import {
  createErrorLogController,
  createListProjectsController,
  createRetryFailedVideoController,
  createSubmitProjectController,
  openDownloadFolderController,
} from "./api/job-controller";
import {
  metadataController,
  thumbnailProxyController,
} from "./api/metadata-controller";
import {
  clearCookiesSettingsController,
  getCookiesSettingsController,
  saveCookiesSettingsController,
} from "./api/settings-controller";
import { API_PORT, SERVE_CLIENT_ASSETS } from "./config";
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
  router.get("/settings/cookies", getCookiesSettingsController);
  router.put("/settings/cookies", saveCookiesSettingsController);
  router.delete("/settings/cookies", clearCookiesSettingsController);
  router.post("/submit", createSubmitProjectController(queueManager));
  router.get("/projects", createListProjectsController(queueManager));
  router.get(
    "/projects/:projectId/errors/:videoId",
    createErrorLogController(queueManager),
  );
  router.post(
    "/projects/:projectId/videos/:videoId/retry",
    createRetryFailedVideoController(queueManager),
  );
  router.post("/download-folder", openDownloadFolderController);

  // Health check endpoint for Tauri app startup verification
  router.get("/health", (ctx) => {
    ctx.body = { status: "ok" };
  });

  app.use(cors());
  app.use(bodyParser({ jsonLimit: "2mb" }));
  app.use(router.routes());
  app.use(router.allowedMethods());

  // Serve client assets in production (when running inside Tauri)
  if (SERVE_CLIENT_ASSETS) {
    const __dirname = path.dirname(fileURLToPath(import.meta.url));
    const clientDistPath = path.join(__dirname, "../client/dist");

    // Middleware to serve static files
    app.use(async (ctx, next) => {
      // Only handle non-API routes
      if (!ctx.path.startsWith("/api")) {
        const filePath = path.join(
          clientDistPath,
          ctx.path === "/" ? "index.html" : ctx.path,
        );
        try {
          await ctx.sendfile(filePath);
        } catch {
          // File not found, serve index.html for SPA routing
          try {
            await ctx.sendfile(path.join(clientDistPath, "index.html"));
          } catch {
            ctx.status = 404;
            ctx.body = { error: "Not found" };
          }
        }
      } else {
        await next();
      }
    });
  }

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
