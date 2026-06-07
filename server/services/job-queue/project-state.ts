import {
  type ProjectJob,
  projectJobSchema,
  type VideoJob,
} from "@yt/shared";

export const nowIso = () => new Date().toISOString();

export const toProjectStatus = (project: ProjectJob): ProjectJob["status"] => {
  const statusList = project.videos.map((video) => video.status);
  const queuedCount = statusList.filter((status) => status === "QUEUED").length;
  const processingCount = statusList.filter(
    (status) => status === "PROCESSING",
  ).length;
  const completeCount = statusList.filter(
    (status) => status === "COMPLETE",
  ).length;
  const failedCount = statusList.filter((status) => status === "FAILED").length;

  if (processingCount > 0) {
    return "PROCESSING";
  }

  if (queuedCount > 0) {
    return "QUEUED";
  }

  if (completeCount === statusList.length) {
    return "COMPLETE";
  }

  if (failedCount === statusList.length) {
    return "FAILED";
  }

  return "PARTIALLY_SUCCESSFUL";
};

export const withRecoveredVideoStatus = (video: VideoJob): VideoJob => {
  if (video.status !== "PROCESSING") {
    return video;
  }

  return {
    ...video,
    status: "QUEUED",
  };
};

export const deriveProjectFromVideos = (
  projectId: string,
  videos: VideoJob[],
): ProjectJob => {
  const firstVideo = videos[0];

  if (!firstVideo) {
    throw new Error(`Cannot derive project "${projectId}" from empty video list`);
  }

  const firstSeriesTitle = firstVideo.videoKind === "EPISODE"
    ? firstVideo.episodeDetails.seriesTitle
    : "Series";
  const isMovieProject = videos.every((video) => video.videoKind === "MOVIE");
  const sourceKind: ProjectJob["sourceKind"] = videos.length > 1
    ? "PLAYLIST"
    : "SINGLE";
  const treatmentMode: ProjectJob["treatmentMode"] = isMovieProject
    ? "MOVIE"
    : sourceKind === "PLAYLIST"
      ? "PLAYLIST_SERIES"
      : "SERIES_SINGLE";

  const timestamps = videos.flatMap((video) =>
    [video.startedAt, video.completedAt].filter(
      (value): value is string => typeof value === "string" && value.length > 0,
    ),
  );

  const createdAt = timestamps.length > 0
    ? [...timestamps].sort((left, right) => left.localeCompare(right))[0]
    : nowIso();
  const updatedAt = timestamps.length > 0
    ? [...timestamps].sort((left, right) => right.localeCompare(left))[0]
    : nowIso();

  const project = projectJobSchema.parse({
    projectId,
    sourceUrl: firstVideo.sourceUrl,
    sourceKind,
    treatmentMode,
    includeThumbnails: videos.some(
      (video) => Boolean(video.thumbnailUrl) || Boolean(video.thumbnailRelativePath),
    ),
    ...(isMovieProject
      ? {}
      : {
        seriesDetails: {
          title: firstSeriesTitle,
        },
      }),
    status: "QUEUED",
    createdAt,
    updatedAt,
    videos,
  });

  project.status = toProjectStatus(project);
  project.updatedAt = nowIso();
  return project;
};
