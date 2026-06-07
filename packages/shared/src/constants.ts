export const MAX_WORKER_CONCURRENCY = 2;
export const QUEUE_POLL_INTERVAL_MS = 750;

export const JOB_STATUSES = [
  "QUEUED",
  "PROCESSING",
  "COMPLETE",
  "FAILED",
] as const;
export const PROJECT_STATUSES = [
  "QUEUED",
  "PROCESSING",
  "COMPLETE",
  "FAILED",
  "PARTIALLY_SUCCESSFUL",
] as const;

export const SOURCE_KINDS = ["SINGLE", "PLAYLIST"] as const;
export const TREATMENT_MODES = [
  "MOVIE",
  "SERIES_SINGLE",
  "PLAYLIST_SERIES",
] as const;
export const VIDEO_KINDS = ["MOVIE", "EPISODE"] as const;

export const DEFAULT_DOWNLOAD_DIRECTORY = "downloads";
