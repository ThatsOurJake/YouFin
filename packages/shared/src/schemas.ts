import { z } from "zod";
import {
  JOB_STATUSES,
  PROJECT_STATUSES,
  SOURCE_KINDS,
  TREATMENT_MODES,
  VIDEO_KINDS,
} from "./constants";

const POSITIVE_INT_MIN = 1;
const SEASON_NUMBER_MIN = 0;
const UPLOAD_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const MAX_COOKIES_TEXT_LENGTH = 1024 * 1024;

export const jobStatusSchema = z.enum(JOB_STATUSES);
export const projectStatusSchema = z.enum(PROJECT_STATUSES);
export const sourceKindSchema = z.enum(SOURCE_KINDS);
export const treatmentModeSchema = z.enum(TREATMENT_MODES);
export const videoKindSchema = z.enum(VIDEO_KINDS);

const allowedYouTubeHosts = new Set([
  "youtube.com",
  "www.youtube.com",
  "m.youtube.com",
  "music.youtube.com",
  "youtu.be",
]);

export const youtubeUrlSchema = z
  .string()
  .url()
  .refine((value) => {
    try {
      const parsedUrl = new URL(value);
      const isValidProtocol =
        parsedUrl.protocol === "https:" || parsedUrl.protocol === "http:";
      return (
        isValidProtocol &&
        allowedYouTubeHosts.has(parsedUrl.hostname.toLowerCase())
      );
    } catch {
      return false;
    }
  }, "Only valid YouTube URLs are allowed");

export const metadataRequestSchema = z.object({
  url: youtubeUrlSchema,
});

export const metadataErrorCodeSchema = z.enum(["COOKIES_REQUIRED"]);

export const metadataErrorResponseSchema = z.object({
  error: z.string().min(1),
  details: z.string().optional(),
  code: metadataErrorCodeSchema.optional(),
});

export const cookiesSettingsStatusSchema = z.object({
  configured: z.boolean(),
});

export const saveCookiesSettingsRequestSchema = z.object({
  cookiesText: z.string().min(1).max(MAX_COOKIES_TEXT_LENGTH),
});

export const metadataVideoSchema = z.object({
  videoId: z.string().min(1),
  sourceUrl: youtubeUrlSchema,
  title: z.string().min(1),
  uploadedAt: z.string().regex(UPLOAD_DATE_PATTERN).optional(),
  description: z.string().optional(),
  uploader: z.string().optional(),
  thumbnailUrl: z.string().url().optional(),
  durationSeconds: z.number().int().nonnegative().optional(),
  releaseYear: z.number().int().min(1900).max(3000).optional(),
  autoSeasonNumber: z.number().int().min(SEASON_NUMBER_MIN).optional(),
  autoEpisodeNumber: z.number().int().min(POSITIVE_INT_MIN).optional(),
  displaySeasonNumber: z.number().int().min(SEASON_NUMBER_MIN).optional(),
  displayEpisodeNumber: z.number().int().min(POSITIVE_INT_MIN).optional(),
});

export const metadataResponseSchema = z.object({
  sourceKind: sourceKindSchema,
  sourceTitle: z.string().optional(),
  sourceDescription: z.string().optional(),
  videos: z.array(metadataVideoSchema).min(1),
});

export const seriesDetailsSchema = z.object({
  title: z.string().min(1),
  year: z.number().int().min(1900).max(3000).optional(),
  description: z.string().optional(),
  seasonNumber: z.number().int().min(POSITIVE_INT_MIN).optional(),
  seasonName: z.string().optional(),
  seasonNames: z.record(z.string().regex(/^\d+$/), z.string().min(1)).optional(),
  seasonDescriptions: z.record(z.string().regex(/^\d+$/), z.string()).optional(),
  seasonFolderNames: z
    .record(z.string().regex(/^\d+$/), z.string().min(1))
    .optional(),
});

export const movieDetailsSchema = z.object({
  title: z.string().min(1),
  year: z.number().int().min(1900).max(3000).optional(),
});

export const episodeDetailsSchema = z.object({
  seriesTitle: z.string().min(1),
  seasonNumber: z.number().int().min(SEASON_NUMBER_MIN),
  episodeNumber: z.number().int().min(POSITIVE_INT_MIN),
  displaySeasonNumber: z.number().int().min(SEASON_NUMBER_MIN).optional(),
  displayEpisodeNumber: z.number().int().min(POSITIVE_INT_MIN).optional(),
  episodeTitle: z.string().min(1),
});

const videoSubmissionBaseSchema = z.object({
  videoId: z.string().min(1),
  sourceUrl: youtubeUrlSchema,
  originalTitle: z.string().min(1),
  uploadedAt: z.string().regex(UPLOAD_DATE_PATTERN).optional(),
  description: z.string().optional(),
  uploader: z.string().optional(),
  thumbnailUrl: z.string().url().optional(),
  durationSeconds: z.number().int().nonnegative().optional(),
  releaseYear: z.number().int().min(1900).max(3000).optional(),
});

export const movieVideoSubmissionSchema = videoSubmissionBaseSchema.extend({
  videoKind: z.literal("MOVIE"),
  movieDetails: movieDetailsSchema,
});

export const episodeVideoSubmissionSchema = videoSubmissionBaseSchema.extend({
  videoKind: z.literal("EPISODE"),
  episodeDetails: episodeDetailsSchema,
});

export const videoSubmissionSchema = z.discriminatedUnion("videoKind", [
  movieVideoSubmissionSchema,
  episodeVideoSubmissionSchema,
]);

const projectCoreSchema = z.object({
  sourceUrl: youtubeUrlSchema,
  sourceKind: sourceKindSchema,
  treatmentMode: treatmentModeSchema,
  includeThumbnails: z.boolean(),
  seriesDetails: seriesDetailsSchema.optional(),
});

const validateProjectConsistency = (
  value: {
    treatmentMode: string;
    sourceKind: string;
    seriesDetails?: unknown;
    videos: Array<{ videoKind: string }>;
  },
  ctx: z.RefinementCtx,
) => {
  const isMovieProject = value.treatmentMode === "MOVIE";
  const requiresSeriesDetails = value.treatmentMode !== "MOVIE";

  if (
    value.treatmentMode === "PLAYLIST_SERIES" &&
    value.sourceKind !== "PLAYLIST"
  ) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["sourceKind"],
      message: "PLAYLIST_SERIES treatment mode requires a playlist URL",
    });
  }

  if (requiresSeriesDetails && !value.seriesDetails) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["seriesDetails"],
      message: "Series details are required for series-based projects",
    });
  }

  value.videos.forEach((video, index) => {
    if (isMovieProject && video.videoKind !== "MOVIE") {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["videos", index, "videoKind"],
        message: "Movie projects can only contain MOVIE videos",
      });
    }

    if (!isMovieProject && video.videoKind !== "EPISODE") {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["videos", index, "videoKind"],
        message: "Series projects can only contain EPISODE videos",
      });
    }
  });
};

export const projectSubmissionSchema = projectCoreSchema
  .extend({
    projectId: z.string().uuid().optional(),
    videos: z.array(videoSubmissionSchema).min(1),
  })
  .superRefine(validateProjectConsistency);

const videoJobFieldsSchema = z.object({
  projectId: z.string().min(1),
  status: jobStatusSchema,
  outputRelativePath: z.string().optional(),
  outputTemplateRelativePath: z.string().min(1),
  nfoRelativePath: z.string().min(1),
  thumbnailRelativePath: z.string().optional(),
  errorLogFile: z.string().optional(),
  failureReason: z.string().optional(),
  startedAt: z.string().optional(),
  completedAt: z.string().optional(),
});

export const movieVideoJobSchema =
  movieVideoSubmissionSchema.merge(videoJobFieldsSchema);
export const episodeVideoJobSchema =
  episodeVideoSubmissionSchema.merge(videoJobFieldsSchema);
export const videoJobSchema = z.discriminatedUnion("videoKind", [
  movieVideoJobSchema,
  episodeVideoJobSchema,
]);

export const projectJobSchema = projectCoreSchema
  .extend({
    projectId: z.string().min(1),
    status: projectStatusSchema,
    createdAt: z.string(),
    updatedAt: z.string(),
    videos: z.array(videoJobSchema).min(1),
  })
  .superRefine(validateProjectConsistency);

export const submitProjectResponseSchema = z.object({
  projectId: z.string().min(1),
  status: projectStatusSchema,
});

export const projectsResponseSchema = z.object({
  projects: z.array(projectJobSchema),
});

export const errorLogResponseSchema = z.object({
  content: z.string(),
});

export const retryVideoRouteParamsSchema = z.object({
  projectId: z.string().min(1),
  videoId: z.string().min(1),
});

export const retryVideoResponseSchema = z.object({
  projectId: z.string().min(1),
  videoId: z.string().min(1),
  status: jobStatusSchema,
});

export type JobStatus = z.infer<typeof jobStatusSchema>;
export type ProjectStatus = z.infer<typeof projectStatusSchema>;
export type SourceKind = z.infer<typeof sourceKindSchema>;
export type TreatmentMode = z.infer<typeof treatmentModeSchema>;
export type VideoKind = z.infer<typeof videoKindSchema>;

export type MetadataRequest = z.infer<typeof metadataRequestSchema>;
export type MetadataVideo = z.infer<typeof metadataVideoSchema>;
export type MetadataResponse = z.infer<typeof metadataResponseSchema>;
export type MetadataErrorCode = z.infer<typeof metadataErrorCodeSchema>;
export type MetadataErrorResponse = z.infer<typeof metadataErrorResponseSchema>;
export type CookiesSettingsStatus = z.infer<
  typeof cookiesSettingsStatusSchema
>;
export type SaveCookiesSettingsRequest = z.infer<
  typeof saveCookiesSettingsRequestSchema
>;

export type SeriesDetails = z.infer<typeof seriesDetailsSchema>;
export type MovieDetails = z.infer<typeof movieDetailsSchema>;
export type EpisodeDetails = z.infer<typeof episodeDetailsSchema>;

export type MovieVideoSubmission = z.infer<typeof movieVideoSubmissionSchema>;
export type EpisodeVideoSubmission = z.infer<
  typeof episodeVideoSubmissionSchema
>;
export type VideoSubmission = z.infer<typeof videoSubmissionSchema>;
export type ProjectSubmission = z.infer<typeof projectSubmissionSchema>;

export type MovieVideoJob = z.infer<typeof movieVideoJobSchema>;
export type EpisodeVideoJob = z.infer<typeof episodeVideoJobSchema>;
export type VideoJob = z.infer<typeof videoJobSchema>;
export type ProjectJob = z.infer<typeof projectJobSchema>;
export type RetryVideoRouteParams = z.infer<typeof retryVideoRouteParamsSchema>;
export type RetryVideoResponse = z.infer<typeof retryVideoResponseSchema>;
