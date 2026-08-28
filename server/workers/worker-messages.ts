import type { SeriesDetails, VideoJob } from "@yt/shared";

export interface DownloadWorkerPayload {
  cookiesFilePath?: string;
  downloadRoot: string;
  errorLogDirectory: string;
  includeThumbnails: boolean;
  seriesDetails?: SeriesDetails;
  videoJob: VideoJob;
}

export interface DownloadWorkerCompletedMessage {
  type: "COMPLETE";
  videoId: string;
  outputRelativePath: string;
  nfoRelativePath: string;
  thumbnailRelativePath?: string;
}

export interface DownloadWorkerFailedMessage {
  type: "FAILED";
  videoId: string;
  failureReason: string;
  errorLogFile: string;
}

export type DownloadWorkerMessage =
  | DownloadWorkerCompletedMessage
  | DownloadWorkerFailedMessage;
