import { buildVideoArtifactPlan } from "@yt/shared";
import {
  Button,
  Checkbox,
  Divider,
  Empty,
  Flex,
  Image,
  Input,
  InputNumber,
  message,
  Select,
  Space,
  Tag,
  Typography,
} from "antd";
import { useEffect, useMemo, useState } from "react";
import { getThumbnailProxyUrl } from "../../api/api-client";
import {
  getSeasonFolderName,
  getSeasonLabel,
  remapDraftForTreatment,
  syncSeriesTitleAcrossEpisodes,
} from "../../utils/draft-builder";
import {
  applySeasonMassRename,
  type BaseMetadataEditorProps,
  renumberSeasonEpisodes,
  type SeasonMassRenameOptions,
  treatmentOptions,
  updateVideoInDraft,
} from "./shared";
import { SeasonMassRenameModal } from "./SeasonMassRenameModal";

const { Text } = Typography;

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
        <section className="season-column">
          <div className="season-column-top">
            <Text className="ui-label">Series title</Text>
            <Input
              value={draft.seriesDetails?.title}
              onChange={(event) => {
                onChange(syncSeriesTitleAcrossEpisodes(draft, event.target.value));
              }}
            />

            <Text className="ui-label u-mt-md">Series year</Text>
            <InputNumber
              min={1900}
              max={3000}
              className="u-w-full"
              value={draft.seriesDetails?.year}
              onChange={(value) => {
                if (!draft.seriesDetails) {
                  return;
                }

                onChange({
                  ...draft,
                  seriesDetails: {
                    ...draft.seriesDetails,
                    year: value ?? undefined,
                  },
                });
              }}
            />

            <div className="u-mt-md">
              <Checkbox
                checked={draft.includeThumbnails}
                onChange={(event) => {
                  onChange({
                    ...draft,
                    includeThumbnails: event.target.checked,
                  });
                }}
              >
                Download thumbnails
              </Checkbox>
            </div>

            <Text className="ui-label u-mt-md">Treatment mode</Text>
            <Select
              value={draft.treatmentMode}
              options={treatmentOptions(draft.sourceKind)}
              onChange={(nextTreatment) => {
                const nextDraft = remapDraftForTreatment(draft, nextTreatment);
                onChange(nextDraft);
                onUnsortedVideoIdsChange(
                  nextDraft.treatmentMode === "MOVIE"
                    ? new Set()
                    : new Set(nextDraft.videos.map((video) => video.videoId)),
                );
              }}
              className="u-w-full"
            />
          </div>

          <div className="season-list-wrap">
            <button
              type="button"
              className={activeSeasonKey === "UNSORTED" ? "season-row active" : "season-row"}
              onClick={() => {
                setActiveSeasonKey("UNSORTED");
                setSelectedEpisodeId(null);
              }}
            >
              <span className="dot warning" />
              <span>Unsorted</span>
              <span className="count">{unsortedVideos.length}</span>
            </button>

            {seasonNumbers.map((seasonNumber) => {
              const label =
                draft.seriesDetails?.seasonNames?.[seasonNumber.toString()] ??
                getSeasonLabel(seasonNumber);

              return (
                <button
                  type="button"
                  key={seasonNumber}
                  className={
                    activeSeasonKey === seasonNumber.toString() ? "season-row active" : "season-row"
                  }
                  onClick={() => {
                    setActiveSeasonKey(seasonNumber.toString());
                    setSelectedUnsortedIds(new Set());
                  }}
                >
                  <span className="dot accent" />
                  <span>{label}</span>
                  <span className="count">{seasonCountByNumber.get(seasonNumber) ?? 0}</span>
                </button>
              );
            })}
          </div>

          <Button type="dashed" block onClick={addNewSeason}>
            Add new season
          </Button>
        </section>

        <section className="episodes-column">
          {activeSeasonKey === "UNSORTED" ? (
            <>
              <div className="column-header">
                <div>
                  <Text className="ui-label">Unsorted videos</Text>
                  <Text type="secondary" className="u-block u-text-11">
                    Select videos and assign them to a season
                  </Text>
                </div>

                <Button
                  size="small"
                  onClick={() => {
                    if (selectedUnsortedIds.size === unsortedVideos.length) {
                      setSelectedUnsortedIds(new Set());
                      return;
                    }

                    setSelectedUnsortedIds(new Set(unsortedVideos.map((video) => video.videoId)));
                  }}
                >
                  Select all
                </Button>
              </div>

              {selectedUnsortedIds.size > 0 && (
                <div className="unsorted-action-bar">
                  <Text strong className="u-mr-sm">
                    {selectedUnsortedIds.size} selected
                  </Text>
                  <Space size={6} wrap>
                    <Button size="small" onClick={() => assignSelectedUnsorted(0)}>
                      Move to Specials
                    </Button>
                    {seasonNumbers.filter((seasonNumber) => seasonNumber !== 0).map((seasonNumber) => (
                      <Button
                        key={seasonNumber}
                        size="small"
                        onClick={() => assignSelectedUnsorted(seasonNumber)}
                      >
                        {`Move to S${seasonNumber}`}
                      </Button>
                    ))}
                    <Button size="small" type="primary" onClick={assignSelectedToNewSeason}>
                      Move to new season
                    </Button>
                  </Space>
                </div>
              )}

              <div className="unsorted-list">
                {unsortedVideos.map((video) => (
                  <label
                    key={video.videoId}
                    className={
                      selectedUnsortedIds.has(video.videoId)
                        ? "unsorted-card selected"
                        : "unsorted-card"
                    }
                  >
                    <input
                      type="checkbox"
                      checked={selectedUnsortedIds.has(video.videoId)}
                      onChange={() => toggleUnsortedSelection(video.videoId)}
                    />
                    {video.thumbnailUrl ? (
                      <Image
                        src={getThumbnailProxyUrl(video.thumbnailUrl)}
                        alt={video.originalTitle}
                        width={96}
                        height={54}
                        className="u-img-cover-r6"
                        preview={false}
                      />
                    ) : (
                      <div className="thumb-placeholder" />
                    )}
                    <div className="unsorted-copy">
                      <Text>{video.originalTitle}</Text>
                      <Text type="secondary" className="u-text-11">
                        {video.uploadedAt ?? "Unknown date"}
                      </Text>
                    </div>
                  </label>
                ))}
              </div>
            </>
          ) : (
            <>
              <div className="column-header season-header-block">
                <Text className="ui-label">{activeSeasonTitle}</Text>
                {activeSeasonNumber !== null && (
                  <Button danger size="small" onClick={() => removeSeason(activeSeasonNumber)}>
                    Remove season
                  </Button>
                )}
              </div>
              {activeSeasonNumber !== null && draft.seriesDetails && (
                <div className="season-settings-panel">
                  <Text className="ui-label">Season label</Text>
                  <Input
                    value={
                      draft.seriesDetails.seasonNames?.[activeSeasonNumber.toString()] ??
                      getSeasonLabel(activeSeasonNumber)
                    }
                    onChange={(event) => {
                      setSeasonLabel(activeSeasonNumber, event.target.value);
                    }}
                  />

                  <Text className="ui-label u-mt-md">NFO folder name</Text>
                  <Input
                    value={
                      draft.seriesDetails.seasonFolderNames?.[activeSeasonNumber.toString()] ??
                      getSeasonFolderName(activeSeasonNumber)
                    }
                    onChange={(event) => {
                      setSeasonFolderName(activeSeasonNumber, event.target.value);
                    }}
                  />

                  <Text className="ui-label u-mt-md">
                    Season description
                  </Text>
                  <Input.TextArea
                    rows={3}
                    value={
                      draft.seriesDetails.seasonDescriptions?.[
                      activeSeasonNumber.toString()
                      ] ?? ""
                    }
                    onChange={(event) => {
                      setSeasonDescription(activeSeasonNumber, event.target.value);
                    }}
                  />

                  <Button
                    className="season-mass-rename-button"
                    onClick={() => setIsSeasonMassRenameOpen(true)}
                  >
                    Mass rename episode fields
                  </Button>
                </div>
              )}

              <div className="season-list-episodes">
                {seasonEpisodes.map((video) => (
                  <button
                    type="button"
                    key={video.videoId}
                    className={
                      selectedEpisodeId === video.videoId ? "episode-row selected" : "episode-row"
                    }
                    onClick={() => setSelectedEpisodeId(video.videoId)}
                  >
                    <span className="episode-number">
                      {`E${video.episodeDetails.episodeNumber.toString().padStart(2, "0")}`}
                    </span>
                    {video.thumbnailUrl ? (
                      <Image
                        src={getThumbnailProxyUrl(video.thumbnailUrl)}
                        alt={video.originalTitle}
                        width={80}
                        height={45}
                        className="u-img-cover-r6"
                        preview={false}
                      />
                    ) : (
                      <div className="thumb-placeholder small" />
                    )}
                    <span className="episode-title">{video.episodeDetails.episodeTitle}</span>
                    {editedEpisodeIds.has(video.videoId) && (
                      <Tag color="success" bordered={false}>
                        Edited
                      </Tag>
                    )}
                  </button>
                ))}
              </div>

              <Button type="dashed" block onClick={() => setActiveSeasonKey("UNSORTED")}>
                Move more videos into this season
              </Button>
            </>
          )}
        </section>

        <section className="detail-column">
          {!selectedEpisode ? (
            <div className="detail-empty-state">
              <Empty description="Select an episode to edit details" />
            </div>
          ) : (
            <div className="detail-editor-body">
              <Flex justify="space-between" align="center" className="detail-header-row">
                <Text className="ui-label">
                  {`S${selectedEpisode.episodeDetails.seasonNumber} E${selectedEpisode.episodeDetails.episodeNumber}`}
                </Text>
                <Button
                  size="small"
                  danger
                  type="text"
                  onClick={() => {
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
                >
                  Move to Unsorted
                </Button>
              </Flex>

              <Text className="ui-label">Episode title</Text>
              <Input
                value={selectedEpisode.episodeDetails.episodeTitle}
                onChange={(event) => {
                  updateEpisodeField((video) => ({
                    ...video,
                    episodeDetails: {
                      ...video.episodeDetails,
                      episodeTitle: event.target.value,
                    },
                  }));
                }}
              />

              <div className="detail-grid-two">
                <div>
                  <Text className="ui-label">Season number</Text>
                  <InputNumber
                    min={0}
                    className="u-w-full"
                    value={selectedEpisode.episodeDetails.seasonNumber}
                    onChange={(value) => {
                      updateSelectedEpisodeSeason(value ?? 1);
                    }}
                  />
                </div>

                <div>
                  <Text className="ui-label">Episode number</Text>
                  <InputNumber
                    min={1}
                    className="u-w-full"
                    value={selectedEpisode.episodeDetails.episodeNumber}
                    onChange={(value) => {
                      updateEpisodeField((video) => ({
                        ...video,
                        episodeDetails: {
                          ...video.episodeDetails,
                          episodeNumber: value ?? 1,
                        },
                      }));
                    }}
                  />
                </div>
              </div>

              <Text className="ui-label">Description</Text>
              <Input.TextArea
                rows={6}
                value={selectedEpisode.description}
                onChange={(event) => {
                  updateEpisodeField((video) => ({
                    ...video,
                    description: event.target.value,
                  }));
                }}
              />

              <Divider />

              <Text className="ui-label">Output filename preview</Text>
              <div className="preview-filename-wrap">
                <span className="code-chip">
                  {buildVideoArtifactPlan(draft, selectedEpisode).mediaPreviewRelativePath}
                </span>
                <span className="code-chip">
                  {buildVideoArtifactPlan(draft, selectedEpisode).nfoRelativePath}
                </span>
              </div>

              <Text className="ui-label">Thumbnail preview</Text>
              {selectedEpisode.thumbnailUrl ? (
                <Image
                  src={getThumbnailProxyUrl(selectedEpisode.thumbnailUrl)}
                  alt={selectedEpisode.originalTitle}
                  width={240}
                  height={135}
                  className="u-img-cover-r8"
                  preview={false}
                />
              ) : (
                <Text type="secondary">No thumbnail available</Text>
              )}
            </div>
          )}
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
