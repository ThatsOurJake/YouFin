import {
  errorLogResponseSchema,
  type MetadataResponse,
  metadataResponseSchema,
  type ProjectJob,
  type ProjectSubmission,
  projectsResponseSchema,
  type RetryVideoResponse,
  retryVideoResponseSchema,
  submitProjectResponseSchema,
} from "@yt/shared";

const API_PREFIX = "/api";

const parseJsonResponse = async <T>(
  response: Response,
  parser: (value: unknown) => T,
): Promise<T> => {
  const responseBody = (await response.json()) as unknown;

  if (!response.ok) {
    const responseError =
      typeof responseBody === "object" &&
        responseBody &&
        "error" in responseBody &&
        typeof responseBody.error === "string"
        ? responseBody.error
        : `Request failed with status ${response.status}`;

    throw new Error(responseError);
  }

  return parser(responseBody);
};

export const fetchMetadata = async (url: string): Promise<MetadataResponse> => {
  const response = await fetch(`${API_PREFIX}/metadata`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ url }),
  });

  return parseJsonResponse(response, metadataResponseSchema.parse);
};

export const submitProject = async (project: ProjectSubmission) => {
  const response = await fetch(`${API_PREFIX}/submit`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(project),
  });

  return parseJsonResponse(response, submitProjectResponseSchema.parse);
};

export const fetchProjects = async (): Promise<ProjectJob[]> => {
  const response = await fetch(`${API_PREFIX}/projects`);
  const body = await parseJsonResponse(response, projectsResponseSchema.parse);
  return body.projects;
};

export const fetchErrorLog = async (projectId: string, videoId: string) => {
  const response = await fetch(
    `${API_PREFIX}/projects/${projectId}/errors/${videoId}`,
  );
  const body = await parseJsonResponse(response, errorLogResponseSchema.parse);
  return body.content;
};

export const retryFailedVideo = async (
  projectId: string,
  videoId: string,
): Promise<RetryVideoResponse> => {
  const response = await fetch(
    `${API_PREFIX}/projects/${projectId}/videos/${videoId}/retry`,
    {
      method: "POST",
    },
  );

  return parseJsonResponse(response, retryVideoResponseSchema.parse);
};

export const openDownloadFolder = async () => {
  const response = await fetch(`${API_PREFIX}/download-folder`, {
    method: "POST",
  });

  if (!response.ok) {
    throw new Error("Failed to open download folder");
  }
};

export const getThumbnailProxyUrl = (thumbnailUrl?: string) => {
  if (!thumbnailUrl) {
    return undefined;
  }

  return `${API_PREFIX}/thumbnail?url=${encodeURIComponent(thumbnailUrl)}`;
};
