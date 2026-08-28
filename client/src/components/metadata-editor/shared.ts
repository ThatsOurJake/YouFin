import type { ProjectSubmission } from "@yt/shared";

export interface BaseMetadataEditorProps {
  draft: ProjectSubmission;
  unsortedVideoIds: Set<string>;
  onUnsortedVideoIdsChange: (next: Set<string>) => void;
  onChange: (nextDraft: ProjectSubmission) => void;
}

export type SeasonMassRenameTarget = "EPISODE_TITLE" | "EPISODE_DESCRIPTION";
export type SeasonMassRenameMode = "SIMPLE" | "REGEX";

export interface SeasonMassRenameOptions {
  seasonNumber: number;
  target: SeasonMassRenameTarget;
  mode: SeasonMassRenameMode;
  findText: string;
  replaceText: string;
  caseInsensitive: boolean;
  selectedEpisodeIds: Set<string>;
}

export interface SeasonMassRenamePreviewRow {
  videoId: string;
  episodeNumber: number;
  before: string;
  after: string;
  isChanged: boolean;
  isInvalidResult: boolean;
}

export interface SeasonMassRenamePreview {
  rows: SeasonMassRenamePreviewRow[];
  errorMessage?: string;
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

const escapeRegExp = (value: string) =>
  value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const applyRenameText = (
  source: string,
  mode: SeasonMassRenameMode,
  findText: string,
  replaceText: string,
  caseInsensitive: boolean,
) => {
  if (findText.length === 0) {
    return source;
  }

  if (mode === "SIMPLE") {
    if (!caseInsensitive) {
      return source.replaceAll(findText, replaceText);
    }

    const expression = new RegExp(escapeRegExp(findText), "gi");
    return source.replace(expression, replaceText);
  }

  const flags = caseInsensitive ? "gi" : "g";
  const expression = new RegExp(findText, flags);
  return source.replace(expression, replaceText);
};

export const previewSeasonMassRename = (
  draft: ProjectSubmission,
  options: SeasonMassRenameOptions,
): SeasonMassRenamePreview => {
  const rows: SeasonMassRenamePreviewRow[] = [];

  try {
    for (const video of draft.videos) {
      if (video.videoKind !== "EPISODE") {
        continue;
      }

      if (video.episodeDetails.seasonNumber !== options.seasonNumber) {
        continue;
      }

      const before =
        options.target === "EPISODE_TITLE"
          ? video.episodeDetails.episodeTitle
          : (video.description ?? "");
      const after = applyRenameText(
        before,
        options.mode,
        options.findText,
        options.replaceText,
        options.caseInsensitive,
      );

      rows.push({
        videoId: video.videoId,
        episodeNumber: video.episodeDetails.episodeNumber,
        before,
        after,
        isChanged: before !== after,
        isInvalidResult:
          options.target === "EPISODE_TITLE" && after.trim().length === 0,
      });
    }

    rows.sort((left, right) => left.episodeNumber - right.episodeNumber);

    return { rows };
  } catch (error) {
    return {
      rows,
      errorMessage: error instanceof Error ? error.message : "Invalid rename pattern",
    };
  }
};

export const applySeasonMassRename = (
  draft: ProjectSubmission,
  options: SeasonMassRenameOptions,
) => {
  const preview = previewSeasonMassRename(draft, options);

  if (preview.errorMessage) {
    return draft;
  }

  const rowsByVideoId = new Map(preview.rows.map((row) => [row.videoId, row]));
  const hasAnySelection = options.selectedEpisodeIds.size > 0;
  let hasChanges = false;

  const nextVideos = draft.videos.map((video) => {
    if (video.videoKind !== "EPISODE") {
      return video;
    }

    const row = rowsByVideoId.get(video.videoId);

    if (!row || !row.isChanged || row.isInvalidResult) {
      return video;
    }

    if (hasAnySelection && !options.selectedEpisodeIds.has(video.videoId)) {
      return video;
    }

    hasChanges = true;

    if (options.target === "EPISODE_TITLE") {
      return {
        ...video,
        episodeDetails: {
          ...video.episodeDetails,
          episodeTitle: row.after,
        },
      };
    }

    return {
      ...video,
      description: row.after,
    };
  });

  if (!hasChanges) {
    return draft;
  }

  return {
    ...draft,
    videos: nextVideos,
  };
};
