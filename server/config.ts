import path from "node:path";
import { DEFAULT_DOWNLOAD_DIRECTORY } from "@yt/shared";
import { getAppDirectory } from "./utils/app-directory";

const appDirectory = getAppDirectory();

// Port can be set via PORT or API_PORT env vars (PORT takes precedence)
export const API_PORT = Number(process.env.PORT ?? process.env.API_PORT ?? 8787);

// Serve client assets when running in production (set by Tauri app wrapper)
export const SERVE_CLIENT_ASSETS = process.env.NODE_ENV === "production";

export const JOBS_ROOT_DIRECTORY = path.join(appDirectory, "jobs");
export const VIDEO_JOBS_DIRECTORY = path.join(JOBS_ROOT_DIRECTORY, "videos");
export const PROJECT_JOBS_DIRECTORY = path.join(
  JOBS_ROOT_DIRECTORY,
  "projects",
);
export const ERROR_LOG_DIRECTORY = path.join(JOBS_ROOT_DIRECTORY, "errors");
export const COOKIES_FILE_PATH = path.join(JOBS_ROOT_DIRECTORY, "cookies.txt");

export const DEFAULT_DOWNLOAD_ROOT_DIRECTORY = path.join(
  appDirectory,
  DEFAULT_DOWNLOAD_DIRECTORY,
);

export const LOG_LEVEL = process.env.LOG_LEVEL || "info";
