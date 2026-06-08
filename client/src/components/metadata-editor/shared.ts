import type { ProjectSubmission } from "@yt/shared";

export interface BaseMetadataEditorProps {
  draft: ProjectSubmission;
  unsortedVideoIds: Set<string>;
  onUnsortedVideoIdsChange: (next: Set<string>) => void;
  onChange: (nextDraft: ProjectSubmission) => void;
}

export const treatmentOptions = (sourceKind: ProjectSubmission["sourceKind"]) => {
  if (sourceKind === "PLAYLIST") {
    return [
      {
        value: "PLAYLIST_SERIES",
        label: "Treat as series",
      },
    ];
  }

  return [
    {
      value: "MOVIE",
      label: "Treat as movie",
    },
    {
      value: "SERIES_SINGLE",
      label: "Single video in series",
    },
  ];
};

export const updateVideoInDraft = (
  draft: ProjectSubmission,
  videoId: string,
  updater: (video: ProjectSubmission["videos"][number]) => ProjectSubmission["videos"][number],
) => ({
  ...draft,
  videos: draft.videos.map((video) => (video.videoId === videoId ? updater(video) : video)),
});

export const renumberSeasonEpisodes = (
  draft: ProjectSubmission,
  seasonNumber: number,
  unsortedVideoIds: Set<string>,
) => {
  let nextEpisodeNumber = 1;

  return {
    ...draft,
    videos: draft.videos.map((video) => {
      if (video.videoKind !== "EPISODE") {
        return video;
      }

      if (
        unsortedVideoIds.has(video.videoId) ||
        video.episodeDetails.seasonNumber !== seasonNumber
      ) {
        return video;
      }

      const updatedVideo = {
        ...video,
        episodeDetails: {
          ...video.episodeDetails,
          episodeNumber: nextEpisodeNumber,
        },
      };

      nextEpisodeNumber += 1;
      return updatedVideo;
    }),
  };
};
