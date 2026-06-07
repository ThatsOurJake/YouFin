import type {
  ProjectSubmission,
  TreatmentMode,
  VideoSubmission,
} from "@yt/shared";
import {
  Card,
  Checkbox,
  Col,
  Divider,
  Image,
  Input,
  InputNumber,
  Row,
  Select,
  Space,
  Typography,
} from "antd";
import { useEffect, useMemo, useState } from "react";
import { getThumbnailProxyUrl } from "../api/api-client";
import {
  remapDraftForTreatment,
  setSeasonName,
  syncSeriesTitleAcrossEpisodes,
} from "../utils/draft-builder";

const { Text } = Typography;

interface MetadataEditorProps {
  draft: ProjectSubmission;
  onChange: (nextDraft: ProjectSubmission) => void;
}

interface SeriesPanelProps {
  draft: ProjectSubmission;
  seasonNumbers: number[];
  onChange: (nextDraft: ProjectSubmission) => void;
}

const GUTTER_STICKY_MEDIA_QUERY = "(min-width: 1440px)";

const allowedTreatments: Record<
  ProjectSubmission["sourceKind"],
  TreatmentMode[]
> = {
  SINGLE: ["MOVIE", "SERIES_SINGLE"],
  PLAYLIST: ["PLAYLIST_SERIES"],
};

const updateVideoAtIndex = (
  draft: ProjectSubmission,
  videoIndex: number,
  updater: (video: VideoSubmission) => VideoSubmission,
) => ({
  ...draft,
  videos: draft.videos.map((video, index) =>
    index === videoIndex ? updater(video) : video,
  ),
});

const SeriesPanel = ({ draft, seasonNumbers, onChange }: SeriesPanelProps) => {
  const seriesDetails = draft.seriesDetails;

  if (!seriesDetails || draft.treatmentMode === "MOVIE") {
    return null;
  }

  const showSeriesMetadataInputs = draft.treatmentMode !== "SERIES_SINGLE";

  return (
    <Card
      title="Series Details"
      variant="borderless"
      className="glass-card series-panel-card"
    >
      <Space direction="vertical" size={12} style={{ width: "100%" }}>
        {showSeriesMetadataInputs && (
          <>
            <div>
              <Text>Series title</Text>
              <Input
                style={{ marginTop: 8 }}
                value={seriesDetails.title}
                onChange={(event) => {
                  onChange(
                    syncSeriesTitleAcrossEpisodes(draft, event.target.value),
                  );
                }}
              />
            </div>

            <div>
              <Text>Series year</Text>
              <InputNumber
                style={{ width: "100%", marginTop: 8 }}
                min={1900}
                max={3000}
                value={seriesDetails.year}
                onChange={(value) => {
                  onChange({
                    ...draft,
                    seriesDetails: {
                      ...seriesDetails,
                      year: value ?? undefined,
                    },
                  });
                }}
              />
            </div>

            <div>
              <Text>Series description</Text>
              <Input.TextArea
                style={{ marginTop: 8 }}
                rows={3}
                value={seriesDetails.description}
                onChange={(event) => {
                  onChange({
                    ...draft,
                    seriesDetails: {
                      ...seriesDetails,
                      description: event.target.value,
                    },
                  });
                }}
              />
            </div>

            <Divider style={{ margin: "4px 0" }} />
          </>
        )}

        {seasonNumbers.length === 0 ? (
          <Text type="secondary">No seasons detected yet.</Text>
        ) : (
          seasonNumbers.map((seasonNumber) => (
            <div key={seasonNumber}>
              <Text>{`Season ${seasonNumber} label`}</Text>
              <Input
                style={{ marginTop: 8 }}
                value={seriesDetails.seasonNames?.[seasonNumber.toString()] ?? ""}
                placeholder={`Season ${seasonNumber}`}
                onChange={(event) => {
                  onChange(
                    setSeasonName(draft, seasonNumber, event.target.value),
                  );
                }}
              />
            </div>
          ))
        )}
      </Space>
    </Card>
  );
};

export const MetadataEditor = ({ draft, onChange }: MetadataEditorProps) => {
  const [isWideScreen, setIsWideScreen] = useState(
    window.matchMedia(GUTTER_STICKY_MEDIA_QUERY).matches,
  );

  useEffect(() => {
    const mediaQuery = window.matchMedia(GUTTER_STICKY_MEDIA_QUERY);
    const listener = (event: MediaQueryListEvent) => {
      setIsWideScreen(event.matches);
    };

    mediaQuery.addEventListener("change", listener);
    setIsWideScreen(mediaQuery.matches);

    return () => {
      mediaQuery.removeEventListener("change", listener);
    };
  }, []);

  const treatmentOptions = allowedTreatments[draft.sourceKind].map((value) => ({
    value,
    label:
      value === "MOVIE"
        ? "Treat as movie"
        : value === "SERIES_SINGLE"
          ? "Single video in existing series"
          : "Playlist as series",
  }));

  const seasonNumbers = useMemo(
    () =>
      draft.videos
        .filter((video) => video.videoKind === "EPISODE")
        .map((video) => video.episodeDetails.seasonNumber)
        .filter((value, index, values) => values.indexOf(value) === index)
        .sort((left, right) => left - right),
    [draft.videos],
  );

  const showSeriesSection = draft.treatmentMode !== "MOVIE";
  const shouldUseGutterSticky = isWideScreen && showSeriesSection;
  const shouldRenderInlineSeries = showSeriesSection && !isWideScreen;

  return (
    <div className="metadata-editor-layout">
      <Space
        direction="vertical"
        size={16}
        style={{ width: "100%" }}
        className="metadata-editor-main"
      >
        <Card title="Project Settings" variant="borderless" className="glass-card">
          <Row gutter={[16, 16]}>
            <Col xs={24} md={12}>
              <Text>Treatment mode</Text>
              <Select
                style={{ width: "100%", marginTop: 8 }}
                value={draft.treatmentMode}
                options={treatmentOptions}
                onChange={(nextTreatment) => {
                  onChange(remapDraftForTreatment(draft, nextTreatment));
                }}
              />
            </Col>

            <Col xs={24}>
              <Checkbox
                checked={draft.includeThumbnails}
                onChange={(event) => {
                  onChange({
                    ...draft,
                    includeThumbnails: event.target.checked,
                  });
                }}
              >
                Download thumbnails as sidecar images
              </Checkbox>
            </Col>
          </Row>
        </Card>

        {shouldRenderInlineSeries && (
          <SeriesPanel
            draft={draft}
            seasonNumbers={seasonNumbers}
            onChange={onChange}
          />
        )}

        {draft.videos.map((video, index) => (
          <Card
            key={video.videoId}
            title={`Video ${index + 1}`}
            className="glass-card"
            variant="borderless"
          >
            <Row gutter={[16, 16]}>
              <Col xs={24} md={12}>
                <Text>Original title</Text>
                <Input
                  style={{ marginTop: 8 }}
                  value={video.originalTitle}
                  disabled
                />
              </Col>

              <Col xs={24} md={12}>
                <Text>Uploaded date</Text>
                <Input
                  style={{ marginTop: 8 }}
                  value={video.uploadedAt ?? "Unknown"}
                  disabled
                />
              </Col>

              <Col xs={24}>
                <Text>Thumbnail</Text>
                <div style={{ marginTop: 8 }}>
                  {video.thumbnailUrl ? (
                    <Image
                      src={getThumbnailProxyUrl(video.thumbnailUrl)}
                      alt={video.originalTitle}
                      width={220}
                      height={124}
                      style={{ objectFit: "cover", borderRadius: 8 }}
                    />
                  ) : (
                    <Text type="secondary">No thumbnail available</Text>
                  )}
                </div>
              </Col>

              <Col xs={24}>
                <Text>Description</Text>
                <Input.TextArea
                  style={{ marginTop: 8 }}
                  rows={3}
                  value={video.description}
                  onChange={(event) => {
                    onChange(
                      updateVideoAtIndex(draft, index, (currentVideo) => ({
                        ...currentVideo,
                        description: event.target.value,
                      })),
                    );
                  }}
                />
              </Col>

              {video.videoKind === "MOVIE" ? (
                <>
                  <Col xs={24} md={14}>
                    <Text>Movie title</Text>
                    <Input
                      style={{ marginTop: 8 }}
                      value={video.movieDetails.title}
                      onChange={(event) => {
                        onChange(
                          updateVideoAtIndex(draft, index, (currentVideo) => {
                            if (currentVideo.videoKind !== "MOVIE") {
                              return currentVideo;
                            }

                            return {
                              ...currentVideo,
                              movieDetails: {
                                ...currentVideo.movieDetails,
                                title: event.target.value,
                              },
                            };
                          }),
                        );
                      }}
                    />
                  </Col>

                  <Col xs={24} md={10}>
                    <Text>Movie year</Text>
                    <InputNumber
                      style={{ width: "100%", marginTop: 8 }}
                      min={1900}
                      max={3000}
                      value={video.movieDetails.year}
                      onChange={(value) => {
                        onChange(
                          updateVideoAtIndex(draft, index, (currentVideo) => {
                            if (currentVideo.videoKind !== "MOVIE") {
                              return currentVideo;
                            }

                            return {
                              ...currentVideo,
                              movieDetails: {
                                ...currentVideo.movieDetails,
                                year: value ?? undefined,
                              },
                            };
                          }),
                        );
                      }}
                    />
                  </Col>
                </>
              ) : (
                <>
                  <Col xs={24} md={14}>
                    <Text>Episode title</Text>
                    <Input
                      style={{ marginTop: 8 }}
                      value={video.episodeDetails.episodeTitle}
                      onChange={(event) => {
                        onChange(
                          updateVideoAtIndex(draft, index, (currentVideo) => {
                            if (currentVideo.videoKind !== "EPISODE") {
                              return currentVideo;
                            }

                            return {
                              ...currentVideo,
                              episodeDetails: {
                                ...currentVideo.episodeDetails,
                                episodeTitle: event.target.value,
                              },
                            };
                          }),
                        );
                      }}
                    />
                  </Col>

                  <Col xs={24} md={5}>
                    <Text>Season</Text>
                    <InputNumber
                      style={{ width: "100%", marginTop: 8 }}
                      min={1}
                      value={video.episodeDetails.seasonNumber}
                      onChange={(value) => {
                        onChange(
                          updateVideoAtIndex(draft, index, (currentVideo) => {
                            if (currentVideo.videoKind !== "EPISODE") {
                              return currentVideo;
                            }

                            return {
                              ...currentVideo,
                              episodeDetails: {
                                ...currentVideo.episodeDetails,
                                seasonNumber: value ?? 1,
                              },
                            };
                          }),
                        );
                      }}
                    />
                  </Col>

                  <Col xs={24} md={5}>
                    <Text>Episode</Text>
                    <InputNumber
                      style={{ width: "100%", marginTop: 8 }}
                      min={1}
                      value={video.episodeDetails.episodeNumber}
                      onChange={(value) => {
                        onChange(
                          updateVideoAtIndex(draft, index, (currentVideo) => {
                            if (currentVideo.videoKind !== "EPISODE") {
                              return currentVideo;
                            }

                            return {
                              ...currentVideo,
                              episodeDetails: {
                                ...currentVideo.episodeDetails,
                                episodeNumber: value ?? 1,
                              },
                            };
                          }),
                        );
                      }}
                    />
                  </Col>
                </>
              )}
            </Row>
          </Card>
        ))}
      </Space>

      {shouldUseGutterSticky && (
        <div className="series-floating-gutter">
          <div className="series-floating-panel">
            <SeriesPanel
              draft={draft}
              seasonNumbers={seasonNumbers}
              onChange={onChange}
            />
          </div>
        </div>
      )}
    </div>
  );
};
