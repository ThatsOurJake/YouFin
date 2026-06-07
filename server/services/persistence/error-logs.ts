import fs from "node:fs/promises";
import path from "node:path";
import { ERROR_LOG_DIRECTORY } from "../../config";

export const getErrorLogFilePath = (videoId: string) =>
  path.join(ERROR_LOG_DIRECTORY, `${videoId}.err`);

const readErrorLogFromPath = async (errorFilePath: string) => {
  try {
    return await fs.readFile(errorFilePath, "utf8");
  } catch {
    return undefined;
  }
};

export const readErrorLogByFileName = async (
  errorLogFileName: string,
): Promise<string | undefined> => {
  const errorFilePath = path.join(ERROR_LOG_DIRECTORY, errorLogFileName);
  return readErrorLogFromPath(errorFilePath);
};

export const readErrorLog = async (
  videoId: string,
): Promise<string | undefined> => {
  const errorFilePath = getErrorLogFilePath(videoId);
  return readErrorLogFromPath(errorFilePath);
};
