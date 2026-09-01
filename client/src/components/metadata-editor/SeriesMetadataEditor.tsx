import { message } from "antd";
import { useEffect, useMemo, useState } from "react";
import {
  getSeasonFolderName,
  getSeasonLabel,
  remapDraftForTreatment,
  syncSeriesTitleAcrossEpisodes,
} from "../../utils/draft-builder";
import { EpisodeDetailPanel } from "./EpisodeDetailPanel";
import { EpisodesColumn } from "./EpisodesColumn";
import { SeasonSidebar } from "./SeasonSidebar";
import {
  applySeasonMassRename,
  type BaseMetadataEditorProps,
  renumberSeasonEpisodes,
  type SeasonMassRenameOptions,
  updateVideoInDraft,
} from "./shared";
import { SeasonMassRenameModal } from "./SeasonMassRenameModal";

export const SeriesMetadataEditor = ({
  draft,
  unsortedVideoIds,
  onUnsortedVideoIdsChange,
  onChange,
}: BaseMetadataEditorProps) => {
  const [activeSeasonKey, setActiveSeasonKey] = useState<string>("UNSORTED");
  const [selectedUnsortedIds, setSelectedUnsortedIds] = useState<Set<string>>(new Set());
  const [selectedEpisodeId, setSelectedEpisodeId] = useState<string | null>(null);
  const [editedEpisodeIds, setEditedEpisodeIds] = useState<Set<string>>(new Set());
  const [isSeasonMassRenameOpen, setIsSeasonMassRenameOpen] = useState(false);
  const [messageApi, messageContext] = message.useMessage();

  const assignedEpisodeVideos = useMemo(
    () =>
      draft.videos.filter(
        (video): video is Extract<(typeof draft.videos)[number], { videoKind: "EPISODE" }> =>
          video.videoKind === "EPISODE" && !unsortedVideoIds.has(video.videoId),
      ),
    [draft.videos, unsortedVideoIds],
  );

  const seasonNumbers = useMemo(() => {
    const unique = new Set<number>();
    for (const video of assignedEpisodeVideos) {
      unique.add(video.episodeDetails.seasonNumber);
    }

    return [...unique].sort((left, right) => left - right);
  }, [assignedEpisodeVideos]);

  const seasonCountByNumber = useMemo(() => {
    const counts = new Map<number, number>();

    for (const video of assignedEpisodeVideos) {
      const seasonNumber = video.episodeDetails.seasonNumber;
      counts.set(seasonNumber, (counts.get(seasonNumber) ?? 0) + 1);
    }

    return counts;
  }, [assignedEpisodeVideos]);

  useEffect(() => {
    if (activeSeasonKey === "UNSORTED") {
      return;
    }

    const seasonNumber = Number(activeSeasonKey);
    if (!Number.isInteger(seasonNumber)) {
      setActiveSeasonKey("UNSORTED");
      return;
    }

    if (!seasonNumbers.includes(seasonNumber)) {
      setActiveSeasonKey("UNSORTED");
      setSelectedEpisodeId(null);
    }
  }, [activeSeasonKey, seasonNumbers]);

  const unsortedVideos = useMemo(
    () => draft.videos.filter((video) => unsortedVideoIds.has(video.videoId)),
    [draft.videos, unsortedVideoIds],
  );

  const activeSeasonNumber = activeSeasonKey === "UNSORTED" ? null : Number(activeSeasonKey);
  const seasonEpisodes = useMemo(
    () =>
      activeSeasonNumber !== null
        ? assignedEpisodeVideos
          .filter((video) => video.episodeDetails.seasonNumber === activeSeasonNumber)
          .sort(
            (left, right) =>
              left.episodeDetails.episodeNumber - right.episodeDetails.episodeNumber,
          )
        : [],
    [activeSeasonNumber, assignedEpisodeVideos],
  );

  const selectedEpisode = useMemo(
    () =>
      draft.videos.find(
        (video): video is Extract<(typeof draft.videos)[number], { videoKind: "EPISODE" }> =>
          video.videoKind === "EPISODE" && video.videoId === selectedEpisodeId,
      ) ?? null,
    [draft.videos, selectedEpisodeId],
  );

  const addNewSeason = () => {
    if (!draft.seriesDetails) {
      return;
    }

    const nextSeasonNumber = (seasonNumbers.at(-1) ?? 0) + 1;
    const updatedDraft = {
      ...draft,
      seriesDetails: {
        ...draft.seriesDetails,
        seasonNames: {
          ...draft.seriesDetails.seasonNames,
          [nextSeasonNumber.toString()]: getSeasonLabel(nextSeasonNumber),
        },
        seasonFolderNames: {
          ...draft.seriesDetails.seasonFolderNames,
          [nextSeasonNumber.toString()]: getSeasonFolderName(nextSeasonNumber),
        },
      },
    };

    onChange(updatedDraft);
    setActiveSeasonKey(nextSeasonNumber.toString());
  };

  const assignSelectedUnsorted = (seasonNumber: number) => {
    if (selectedUnsortedIds.size === 0) {
      return;
    }

    let nextEpisodeNumber =
      assignedEpisodeVideos
        .filter((video) => video.episodeDetails.seasonNumber === seasonNumber)
        .reduce(
          (maxNumber, currentVideo) =>
            Math.max(maxNumber, currentVideo.episodeDetails.episodeNumber),
          0,
        ) + 1;

    const nextSeasonKey = seasonNumber.toString();
    const nextDraft = {
      ...draft,
      videos: draft.videos.map((video) => {
        if (video.videoKind !== "EPISODE" || !selectedUnsortedIds.has(video.videoId)) {
          return video;
        }

        const assignedVideo = {
          ...video,
          episodeDetails: {
            ...video.episodeDetails,
            seasonNumber,
            episodeNumber: nextEpisodeNumber,
          },
        };

        nextEpisodeNumber += 1;
        return assignedVideo;
      }),
      seriesDetails: draft.seriesDetails
        ? {
          ...draft.seriesDetails,
          seasonNames: {
            ...draft.seriesDetails.seasonNames,
            [nextSeasonKey]:
              draft.seriesDetails.seasonNames?.[nextSeasonKey] ??
              getSeasonLabel(seasonNumber),
          },
          seasonFolderNames: {
            ...draft.seriesDetails.seasonFolderNames,
            [nextSeasonKey]:
              draft.seriesDetails.seasonFolderNames?.[nextSeasonKey] ??
              getSeasonFolderName(seasonNumber),
          },
        }
        : undefined,
    };

    const nextUnsorted = new Set(unsortedVideoIds);
    for (const selectedId of selectedUnsortedIds) {
      nextUnsorted.delete(selectedId);
    }

    onChange(nextDraft);
    onUnsortedVideoIdsChange(nextUnsorted);
    setSelectedUnsortedIds(new Set());
    setActiveSeasonKey(seasonNumber.toString());
  };

  const toggleUnsortedSelection = (videoId: string) => {
    const nextSelected = new Set(selectedUnsortedIds);

    if (nextSelected.has(videoId)) {
      nextSelected.delete(videoId);
    } else {
      nextSelected.add(videoId);
    }

    setSelectedUnsortedIds(nextSelected);
  };

  const assignSelectedToNewSeason = () => {
    const nextSeasonNumber = (seasonNumbers.at(-1) ?? 0) + 1;

    if (!draft.seriesDetails) {
      return;
    }

    const updatedDraft = {
      ...draft,
      seriesDetails: {
        ...draft.seriesDetails,
        seasonNames: {
          ...draft.seriesDetails.seasonNames,
          [nextSeasonNumber.toString()]: getSeasonLabel(nextSeasonNumber),
        },
        seasonFolderNames: {
          ...draft.seriesDetails.seasonFolderNames,
          [nextSeasonNumber.toString()]: getSeasonFolderName(nextSeasonNumber),
        },
      },
    };

    onChange(updatedDraft);
    assignSelectedUnsorted(nextSeasonNumber);
  };

  const setSeasonLabel = (seasonNumber: number, seasonLabel: string) => {
    if (!draft.seriesDetails) {
      return;
    }

    onChange({
      ...draft,
      seriesDetails: {
        ...draft.seriesDetails,
        seasonNames: {
          ...draft.seriesDetails.seasonNames,
          [seasonNumber.toString()]: seasonLabel,
        },
      },
    });
  };

  const setSeasonFolderName = (seasonNumber: number, folderName: string) => {
    if (!draft.seriesDetails) {
      return;
    }

    onChange({
      ...draft,
      seriesDetails: {
        ...draft.seriesDetails,
        seasonFolderNames: {
          ...draft.seriesDetails.seasonFolderNames,
          [seasonNumber.toString()]: folderName,
        },
      },
    });
  };

  const setSeasonDescription = (
    seasonNumber: number,
    seasonDescription: string,
  ) => {
    if (!draft.seriesDetails) {
      return;
    }

    const seasonKey = seasonNumber.toString();
    const nextSeasonDescriptions = {
      ...draft.seriesDetails.seasonDescriptions,
    };

    if (seasonDescription.trim().length === 0) {
      delete nextSeasonDescriptions[seasonKey];
    } else {
      nextSeasonDescriptions[seasonKey] = seasonDescription;
    }

    onChange({
      ...draft,
      seriesDetails: {
        ...draft.seriesDetails,
        seasonDescriptions:
          Object.keys(nextSeasonDescriptions).length > 0
            ? nextSeasonDescriptions
            : undefined,
      },
    });
  };

  const removeSeason = (seasonNumber: number) => {
    const targetIds = assignedEpisodeVideos
      .filter((video) => video.episodeDetails.seasonNumber === seasonNumber)
      .map((video) => video.videoId);

    const nextUnsorted = new Set(unsortedVideoIds);
    for (const id of targetIds) {
      nextUnsorted.add(id);
    }

    onUnsortedVideoIdsChange(nextUnsorted);
    setActiveSeasonKey("UNSORTED");
    setSelectedEpisodeId(null);
  };

  const activeSeasonTitle =
    activeSeasonNumber !== null && draft.seriesDetails
      ? draft.seriesDetails.seasonNames?.[activeSeasonNumber.toString()] ??
      getSeasonLabel(activeSeasonNumber)
      : "";

  const updateEpisodeField = (
    updater: (video: Extract<(typeof draft.videos)[number], { videoKind: "EPISODE" }>) =>
      Extract<(typeof draft.videos)[number], { videoKind: "EPISODE" }>,
  ) => {
    if (!selectedEpisode) {
      return;
    }

    const nextDraft = updateVideoInDraft(draft, selectedEpisode.videoId, (video) => {
      if (video.videoKind !== "EPISODE") {
        return video;
      }

      return updater(video);
    });

    onChange(nextDraft);
    setEditedEpisodeIds((current) => new Set(current).add(selectedEpisode.videoId));
  };

  const updateSelectedEpisodeSeason = (seasonNumber: number) => {
    if (!selectedEpisode || !draft.seriesDetails) {
      return;
    }

    const seasonKey = seasonNumber.toString();
    const nextDraft = updateVideoInDraft(draft, selectedEpisode.videoId, (video) => {
      if (video.videoKind !== "EPISODE") {
        return video;
      }

      return {
        ...video,
        episodeDetails: {
          ...video.episodeDetails,
          seasonNumber,
          ...(seasonNumber === 0
            ? {}
            : {
              displaySeasonNumber: undefined,
              displayEpisodeNumber: undefined,
            }),
        },
      };
    });

    onChange({
      ...nextDraft,
      seriesDetails: {
        ...draft.seriesDetails,
        seasonNames: {
          ...draft.seriesDetails.seasonNames,
          [seasonKey]:
            draft.seriesDetails.seasonNames?.[seasonKey] ??
            getSeasonLabel(seasonNumber),
        },
        seasonFolderNames: {
          ...draft.seriesDetails.seasonFolderNames,
          [seasonKey]:
            draft.seriesDetails.seasonFolderNames?.[seasonKey] ??
            getSeasonFolderName(seasonNumber),
        },
      },
    });
    setEditedEpisodeIds((current) => new Set(current).add(selectedEpisode.videoId));
  };

  const moveSelectedEpisodeToSpecials = () => {
    if (!selectedEpisode || selectedEpisode.episodeDetails.seasonNumber === 0) {
      return;
    }

    const { seasonNumber: previousSeasonNumber, episodeNumber: previousEpisodeNumber } =
      selectedEpisode.episodeDetails;
    const nextSpecialEpisodeNumber =
      assignedEpisodeVideos
        .filter((video) => video.episodeDetails.seasonNumber === 0)
        .reduce(
          (largestEpisodeNumber, video) =>
            Math.max(largestEpisodeNumber, video.episodeDetails.episodeNumber),
          0,
        ) + 1;
    const nextDraft = updateVideoInDraft(draft, selectedEpisode.videoId, (video) => {
      if (video.videoKind !== "EPISODE") {
        return video;
      }

      return {
        ...video,
        episodeDetails: {
          ...video.episodeDetails,
          seasonNumber: 0,
          episodeNumber: nextSpecialEpisodeNumber,
          displaySeasonNumber: previousSeasonNumber,
          displayEpisodeNumber: previousEpisodeNumber,
        },
      };
    });

    onChange(
      renumberSeasonEpisodes(nextDraft, previousSeasonNumber, unsortedVideoIds),
    );
    setEditedEpisodeIds((current) => new Set(current).add(selectedEpisode.videoId));
    setSelectedEpisodeId(null);
    setActiveSeasonKey("0");
  };

  const handleApplySeasonRename = (options: SeasonMassRenameOptions) => {
    const nextDraft = applySeasonMassRename(draft, options);

    if (nextDraft === draft) {
      messageApi.warning("No valid changes to apply");
      return;
    }

    onChange(nextDraft);
    setEditedEpisodeIds((current) => {
      const nextEdited = new Set(current);

      for (const videoId of options.selectedEpisodeIds) {
        nextEdited.add(videoId);
      }

      return nextEdited;
    });
    setIsSeasonMassRenameOpen(false);
    messageApi.success("Season rename applied");
  };

  return (
    <>
      {messageContext}
      <div className="editor-columns-layout">
        <SeasonSidebar
          activeSeasonKey={activeSeasonKey}
          draft={draft}
          seasonCountByNumber={seasonCountByNumber}
          seasonNumbers={seasonNumbers}
          unsortedVideoCount={unsortedVideos.length}
          onActiveSeasonChange={(seasonKey) => {
            setActiveSeasonKey(seasonKey);
            setSelectedEpisodeId(null);
            setSelectedUnsortedIds(new Set());
          }}
          onAddSeason={addNewSeason}
          onIncludeThumbnailsChange={(includeThumbnails) => {
            onChange({ ...draft, includeThumbnails });
          }}
          onSeriesTitleChange={(title) => {
            onChange(syncSeriesTitleAcrossEpisodes(draft, title));
          }}
          onSeriesYearChange={(year) => {
            if (!draft.seriesDetails) {
              return;
            }

            onChange({
              ...draft,
              seriesDetails: { ...draft.seriesDetails, year },
            });
          }}
          onTreatmentModeChange={(treatmentMode) => {
            const nextDraft = remapDraftForTreatment(draft, treatmentMode);
            onChange(nextDraft);
            onUnsortedVideoIdsChange(
              nextDraft.treatmentMode === "MOVIE"
                ? new Set()
                : new Set(nextDraft.videos.map((video) => video.videoId)),
            );
          }}
        />

        <EpisodesColumn
          activeSeasonNumber={activeSeasonNumber}
          activeSeasonTitle={activeSeasonTitle}
          draft={draft}
          editedEpisodeIds={editedEpisodeIds}
          seasonEpisodes={seasonEpisodes}
          seasonNumbers={seasonNumbers}
          selectedEpisodeId={selectedEpisodeId}
          selectedUnsortedIds={selectedUnsortedIds}
          unsortedVideos={unsortedVideos}
          onAssignToSeason={assignSelectedUnsorted}
          onAssignToNewSeason={assignSelectedToNewSeason}
          onMassRenameOpen={() => setIsSeasonMassRenameOpen(true)}
          onRemoveSeason={removeSeason}
          onSeasonDescriptionChange={(description) => {
            if (activeSeasonNumber !== null) {
              setSeasonDescription(activeSeasonNumber, description);
            }
          }}
          onSeasonFolderNameChange={(folderName) => {
            if (activeSeasonNumber !== null) {
              setSeasonFolderName(activeSeasonNumber, folderName);
            }
          }}
          onSeasonLabelChange={(label) => {
            if (activeSeasonNumber !== null) {
              setSeasonLabel(activeSeasonNumber, label);
            }
          }}
          onSelectedEpisodeChange={setSelectedEpisodeId}
          onSelectedUnsortedIdsChange={setSelectedUnsortedIds}
          onShowUnsorted={() => setActiveSeasonKey("UNSORTED")}
          onToggleUnsorted={toggleUnsortedSelection}
        />

        <section className="detail-column">
          <EpisodeDetailPanel
            draft={draft}
            selectedEpisode={selectedEpisode}
            onEpisodeChange={updateEpisodeField}
            onMoveToSpecials={moveSelectedEpisodeToSpecials}
            onMoveToUnsorted={() => {
              if (!selectedEpisode) {
                return;
              }

              const nextUnsorted = new Set(unsortedVideoIds);
              nextUnsorted.add(selectedEpisode.videoId);
              onUnsortedVideoIdsChange(nextUnsorted);
              setSelectedEpisodeId(null);
              onChange(
                renumberSeasonEpisodes(
                  draft,
                  selectedEpisode.episodeDetails.seasonNumber,
                  nextUnsorted,
                ),
              );
            }}
            onSeasonNumberChange={updateSelectedEpisodeSeason}
          />
        </section>
      </div>

      {activeSeasonNumber !== null && (
        <SeasonMassRenameModal
          draft={draft}
          seasonNumber={activeSeasonNumber}
          seasonEpisodes={seasonEpisodes}
          open={isSeasonMassRenameOpen}
          onCancel={() => setIsSeasonMassRenameOpen(false)}
          onApply={handleApplySeasonRename}
        />
      )}
    </>
  );
};
