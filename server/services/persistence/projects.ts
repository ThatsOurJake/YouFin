import path from "node:path";
import type { ProjectJob } from "@yt/shared";
import { PROJECT_JOBS_DIRECTORY } from "../../config";
import { loggerBuilder } from "../../utils/logger";
import {
  MESSAGEPACK_FILE_EXTENSION,
  readDirectorySafely,
  readMessagePackFile,
  writeMessagePackFile,
} from "./io";
import {
  type PersistedProjectRecord,
  parseProjectRecordFromPersistedFile,
} from "./sanitize";

const logger = loggerBuilder({
  location: "Persistence",
});

export const getProjectJobFilePath = (projectId: string) =>
  path.join(
    PROJECT_JOBS_DIRECTORY,
    `${projectId}${MESSAGEPACK_FILE_EXTENSION}`,
  );

export const persistProjectJob = async (projectJob: ProjectJob) => {
  const filePath = getProjectJobFilePath(projectJob.projectId);
  await writeMessagePackFile(filePath, projectJob);
  logger.debug({
    message: `Persisted project job: "${projectJob.projectId}"`,
  });
};

export const loadPersistedProjectRecords = async (): Promise<
  PersistedProjectRecord[]
> => {
  const fileNames = await readDirectorySafely(PROJECT_JOBS_DIRECTORY);
  const projectFiles = fileNames.filter((fileName) =>
    fileName.endsWith(MESSAGEPACK_FILE_EXTENSION),
  );
  const records: PersistedProjectRecord[] = [];

  logger.info({
    message: `Loading persisted projects from "${PROJECT_JOBS_DIRECTORY}" (${projectFiles.length} files).`,
  });

  for (const projectFile of projectFiles) {
    try {
      const projectPath = path.join(PROJECT_JOBS_DIRECTORY, projectFile);
      const decoded = await readMessagePackFile(projectPath);
      records.push(parseProjectRecordFromPersistedFile(projectFile, decoded));
    } catch (error) {
      logger.warn({
        message: `Failed to read persisted project file "${projectFile}": ${error instanceof Error ? error.message : "Unknown read error"}`,
      });
    }
  }

  return records;
};

export const loadPersistedProjectJobs = async (): Promise<ProjectJob[]> => {
  const records = await loadPersistedProjectRecords();
  return records.flatMap((record) =>
    record.parsedProject ? [record.parsedProject] : [],
  );
};
