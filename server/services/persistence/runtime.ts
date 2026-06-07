import {
  ERROR_LOG_DIRECTORY,
  PROJECT_JOBS_DIRECTORY,
  VIDEO_JOBS_DIRECTORY,
} from "../../config";
import { ensureDirectory } from "./io";

export const ensureRuntimeDirectories = async () => {
  await Promise.all([
    ensureDirectory(VIDEO_JOBS_DIRECTORY),
    ensureDirectory(PROJECT_JOBS_DIRECTORY),
    ensureDirectory(ERROR_LOG_DIRECTORY),
  ]);
};
