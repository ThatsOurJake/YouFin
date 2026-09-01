import type {
  MetadataResponse,
  MetadataVideo,
  ProjectSubmission,
  TreatmentMode,
  VideoSubmission,
} from "@yt/shared";

const DEFAULT_SEASON_NUMBER = 1;
const DEFAULT_EPISODE_NUMBER = 1;

export const getSeasonLabel = (seasonNumber: number) =>
  seasonNumber === 0 ? "Specials" : `Season ${seasonNumber}`;

export const getSeasonFolderName = (seasonNumber: number) =>
  `Season ${seasonNumber.toString().padStart(2, "0")}`;

const toSeriesTitle = (metadata: MetadataResponse) =>
  metadata.sourceTitle || metadata.videos[0]?.uploader || "YouTube Series";

const toMovieVideo = (
  video: MetadataVideo,
): Extract<VideoSubmission, { videoKind: "MOVIE" }> => ({
  videoId: video.videoId,
  sourceUrl: video.sourceUrl,
  originalTitle: video.title,
  uploadedAt: video.uploadedAt,
  description: video.description,
  uploader: video.uploader,
  thumbnailUrl: video.thumbnailUrl,
  durationSeconds: video.durationSeconds,
  releaseYear: video.releaseYear,
  videoKind: "MOVIE",
  movieDetails: {
    title: video.title,
    year: video.releaseYear,
  },
});

const toEpisodeVideo = (
  video: MetadataVideo,
  index: number,
  seriesTitle: string,
  seasonNumber: number,
): Extract<VideoSubmission, { videoKind: "EPISODE" }> => ({
  videoId: video.videoId,
  sourceUrl: video.sourceUrl,
  originalTitle: video.title,
  uploadedAt: video.uploadedAt,
  description: video.description,
  uploader: video.uploader,
  thumbnailUrl: video.thumbnailUrl,
  durationSeconds: video.durationSeconds,
  releaseYear: video.releaseYear,
  videoKind: "EPISODE",
  episodeDetails: {
    seriesTitle,
    seasonNumber,
    episodeNumber: video.autoEpisodeNumber ?? index + 1,
    displaySeasonNumber: video.displaySeasonNumber,
    displayEpisodeNumber: video.displayEpisodeNumber,
    episodeTitle: video.title,
  },
});

const transformVideos = (
  metadata: MetadataResponse,
  treatmentMode: TreatmentMode,
  seasonNumber: number,
  seriesTitle: string,
) => {
  if (treatmentMode === "MOVIE") {
    return metadata.videos.map((video) => toMovieVideo(video));
  }

  return metadata.videos.map((video, index) =>
    toEpisodeVideo(video, index, seriesTitle, seasonNumber),
  );
};

export const createDraftFromMetadata = (
  sourceUrl: string,
  metadata: MetadataResponse,
): ProjectSubmission => {
  const isPlaylist = metadata.sourceKind === "PLAYLIST";
  const treatmentMode: TreatmentMode = isPlaylist ? "PLAYLIST_SERIES" : "MOVIE";
  const inferredSeriesTitle = toSeriesTitle(metadata);
  const seasonNumber =
    metadata.videos[0]?.autoSeasonNumber ?? DEFAULT_SEASON_NUMBER;
  const seasonNames = { [seasonNumber.toString()]: getSeasonLabel(seasonNumber) };
  const seasonFolderNames = {
    [seasonNumber.toString()]: getSeasonFolderName(seasonNumber),
  };

  return {
    sourceUrl,
    sourceKind: metadata.sourceKind,
    treatmentMode,
    includeThumbnails: false,
    seriesDetails: isPlaylist
      ? {
        title: inferredSeriesTitle,
        description: metadata.sourceDescription,
        year: metadata.videos[0]?.releaseYear,
        seasonNumber,
        seasonName: getSeasonLabel(seasonNumber),
        seasonNames,
        seasonFolderNames,
      }
      : undefined,
    videos: transformVideos(
      metadata,
      treatmentMode,
      seasonNumber,
      inferredSeriesTitle,
    ),
  };
};

export const mergeMetadataIntoDraft = (
  currentDraft: ProjectSubmission,
  unsortedVideoIds: Set<string>,
  metadata: MetadataResponse,
) => {
  const sortedVideos = currentDraft.videos.filter(
    (video) => !unsortedVideoIds.has(video.videoId),
  );
  const sortedVideoIds = new Set(
    sortedVideos.map((video) => video.videoId),
  );
  const seasonNumber =
    currentDraft.seriesDetails?.seasonNumber ?? DEFAULT_SEASON_NUMBER;
  const seriesTitle =
    currentDraft.seriesDetails?.title || toSeriesTitle(metadata);
  const unsortedVideos = transformVideos(
    metadata,
    currentDraft.treatmentMode,
    seasonNumber,
    seriesTitle,
  ).filter((video) => !sortedVideoIds.has(video.videoId));

  return {
    draft: {
      ...currentDraft,
      sourceKind: metadata.sourceKind,
      videos: [...sortedVideos, ...unsortedVideos],
    },
    unsortedVideoIds: new Set(unsortedVideos.map((video) => video.videoId)),
  };
};

const toMetadataFromDraftVideo = (video: VideoSubmission): MetadataVideo => ({
  videoId: video.videoId,
  sourceUrl: video.sourceUrl,
  title: video.originalTitle,
  uploadedAt: video.uploadedAt,
  description: video.description,
  uploader: video.uploader,
  thumbnailUrl: video.thumbnailUrl,
  durationSeconds: video.durationSeconds,
  releaseYear: video.releaseYear,
  autoSeasonNumber:
    video.videoKind === "EPISODE"
      ? video.episodeDetails.seasonNumber
      : undefined,
  autoEpisodeNumber:
    video.videoKind === "EPISODE"
      ? video.episodeDetails.episodeNumber
      : undefined,
  displaySeasonNumber:
    video.videoKind === "EPISODE"
      ? video.episodeDetails.displaySeasonNumber
      : undefined,
  displayEpisodeNumber:
    video.videoKind === "EPISODE"
      ? video.episodeDetails.displayEpisodeNumber
      : undefined,
});

export const remapDraftForTreatment = (
  currentDraft: ProjectSubmission,
  treatmentMode: TreatmentMode,
): ProjectSubmission => {
  const metadataProjection: MetadataResponse = {
    sourceKind: currentDraft.sourceKind,
    sourceTitle: currentDraft.seriesDetails?.title,
    sourceDescription: currentDraft.seriesDetails?.description,
    videos: currentDraft.videos.map(toMetadataFromDraftVideo),
  };

  const inferredSeriesTitle =
    currentDraft.seriesDetails?.title || toSeriesTitle(metadataProjection);
  const seasonNumber =
    currentDraft.seriesDetails?.seasonNumber ?? DEFAULT_SEASON_NUMBER;
  const requiresSeriesDetails = treatmentMode !== "MOVIE";

  return {
    ...currentDraft,
    treatmentMode,
    seriesDetails: requiresSeriesDetails
      ? {
        title: inferredSeriesTitle,
        description: currentDraft.seriesDetails?.description,
        year: currentDraft.seriesDetails?.year,
        seasonNumber,
        seasonName:
          currentDraft.seriesDetails?.seasonName ?? getSeasonLabel(seasonNumber),
        seasonNames: currentDraft.seriesDetails?.seasonNames ?? {
          [seasonNumber.toString()]: getSeasonLabel(seasonNumber),
        },
        seasonDescriptions: currentDraft.seriesDetails?.seasonDescriptions,
        seasonFolderNames: currentDraft.seriesDetails?.seasonFolderNames ?? {
          [seasonNumber.toString()]: getSeasonFolderName(seasonNumber),
        },
      }
      : undefined,
    videos: transformVideos(
      metadataProjection,
      treatmentMode,
      seasonNumber,
      inferredSeriesTitle,
    ),
  };
};

export const syncSeriesTitleAcrossEpisodes = (
  draft: ProjectSubmission,
  nextSeriesTitle: string,
): ProjectSubmission => ({
  ...draft,
  seriesDetails: draft.seriesDetails
    ? {
      ...draft.seriesDetails,
      title: nextSeriesTitle,
    }
    : {
      title: nextSeriesTitle,
    },
  videos: draft.videos.map((video) => {
    if (video.videoKind !== "EPISODE") {
      return video;
    }

    return {
      ...video,
      episodeDetails: {
        ...video.episodeDetails,
        seriesTitle: nextSeriesTitle,
      },
    };
  }),
});

export const setSeasonName = (
  draft: ProjectSubmission,
  seasonNumber: number,
  seasonName: string,
): ProjectSubmission => {
  if (!draft.seriesDetails) {
    return draft;
  }

  return {
    ...draft,
    seriesDetails: {
      ...draft.seriesDetails,
      seasonNames: {
        ...draft.seriesDetails.seasonNames,
        [seasonNumber.toString()]: seasonName,
      },
    },
  };
};

export const withFallbackEpisodeNumbers = (
  draft: ProjectSubmission,
): ProjectSubmission => ({
  ...draft,
  videos: draft.videos.map((video, index) => {
    if (video.videoKind !== "EPISODE") {
      return video;
    }

    return {
      ...video,
      episodeDetails: {
        ...video.episodeDetails,
        episodeNumber:
          video.episodeDetails.episodeNumber || index + DEFAULT_EPISODE_NUMBER,
      },
    };
  }),
});
