import {
  type ProjectJob,
  projectJobSchema,
  type VideoJob,
  videoJobSchema,
} from "@yt/shared";
import { loggerBuilder } from "../../utils/logger";

const logger = loggerBuilder({
  location: "Persistence",
});

const normalizePersistedValue = (value: unknown): unknown => {
  if (value === null) {
    return undefined;
  }

  if (Array.isArray(value)) {
    return value.map((entry) => normalizePersistedValue(entry));
  }

  if (value && typeof value === "object") {
    const objectEntries = Object.entries(value as Record<string, unknown>)
      .map(([key, entryValue]) => [key, normalizePersistedValue(entryValue)] as const)
      .filter(([, entryValue]) => entryValue !== undefined);

    return Object.fromEntries(objectEntries);
  }

  return value;
};

export interface PersistedProjectRecord {
  fileName: string;
  parsedProject?: ProjectJob;
  projectId?: string;
}

const extractProjectId = (value: unknown) => {
  if (!value || typeof value !== "object") {
    return undefined;
  }

  const maybeProjectId = (value as Record<string, unknown>).projectId;
  return typeof maybeProjectId === "string" && maybeProjectId.length > 0
    ? maybeProjectId
    : undefined;
};

export const parseProjectRecordFromPersistedFile = (
  fileName: string,
  value: unknown,
): PersistedProjectRecord => {
  const normalizedValue = normalizePersistedValue(value);
  const parsed = projectJobSchema.safeParse(normalizedValue);

  if (parsed.success) {
    return {
      fileName,
      parsedProject: parsed.data,
      projectId: parsed.data.projectId,
    };
  }

  const extractedProjectId = extractProjectId(normalizedValue);
  logger.warn({
    message: `Failed to parse persisted project file "${fileName}": ${parsed.error.issues[0]?.message ?? "Unknown schema error"}`,
  });

  return extractedProjectId
    ? {
      fileName,
      projectId: extractedProjectId,
    }
    : {
      fileName,
    };
};

export const parseVideoFromPersistedFile = (
  fileName: string,
  value: unknown,
): VideoJob | undefined => {
  const normalizedValue = normalizePersistedValue(value);
  const parsed = videoJobSchema.safeParse(normalizedValue);

  if (parsed.success) {
    return parsed.data;
  }

  logger.warn({
    message: `Failed to parse persisted video file "${fileName}": ${parsed.error.issues[0]?.message ?? "Unknown schema error"}`,
  });
  return undefined;
};
