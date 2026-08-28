import {
  cookiesSettingsStatusSchema,
  errorLogResponseSchema,
  type CookiesSettingsStatus,
  type MetadataErrorCode,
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

export class MetadataFetchError extends Error {
  public readonly code?: MetadataErrorCode;

  public constructor(message: string, code?: MetadataErrorCode) {
    super(message);
    this.name = "MetadataFetchError";
    this.code = code;
  }
}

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

  const responseBody = (await response.json()) as unknown;

  if (!response.ok) {
    const errorBody =
      typeof responseBody === "object" && responseBody ? responseBody : undefined;
    const message =
      errorBody &&
        "error" in errorBody &&
        typeof errorBody.error === "string"
        ? errorBody.error
        : `Request failed with status ${response.status}`;
    const code =
      errorBody &&
        "code" in errorBody &&
        errorBody.code === "COOKIES_REQUIRED"
        ? errorBody.code
        : undefined;

    throw new MetadataFetchError(message, code);
  }

  return metadataResponseSchema.parse(responseBody);
};

export const fetchCookiesSettings = async (): Promise<CookiesSettingsStatus> => {
  const response = await fetch(`${API_PREFIX}/settings/cookies`);
  return parseJsonResponse(response, cookiesSettingsStatusSchema.parse);
};

export const saveCookiesSettings = async (cookiesText: string) => {
  const response = await fetch(`${API_PREFIX}/settings/cookies`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ cookiesText }),
  });

  return parseJsonResponse(response, cookiesSettingsStatusSchema.parse);
};

export const clearCookiesSettings = async () => {
  const response = await fetch(`${API_PREFIX}/settings/cookies`, {
    method: "DELETE",
  });

  return parseJsonResponse(response, cookiesSettingsStatusSchema.parse);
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
