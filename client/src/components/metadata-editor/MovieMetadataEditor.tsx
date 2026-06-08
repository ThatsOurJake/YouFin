import { buildVideoArtifactPlan, buildVideoNfo } from "@yt/shared";
import { Checkbox, Empty, Image, Input, InputNumber, Select, Space, Typography } from "antd";
import { getThumbnailProxyUrl } from "../../api/api-client";
import { remapDraftForTreatment } from "../../utils/draft-builder";
import {
  type BaseMetadataEditorProps,
  treatmentOptions,
  updateVideoInDraft,
} from "./shared";

const { Text } = Typography;

export const MovieMetadataEditor = ({
  draft,
  onUnsortedVideoIdsChange,
  onChange,
}: BaseMetadataEditorProps) => {
  const movieVideo = draft.videos.find(
    (video): video is Extract<(typeof draft.videos)[number], { videoKind: "MOVIE" }> =>
      video.videoKind === "MOVIE",
  );

  if (!movieVideo) {
    return <Empty description="No movie metadata available" />;
  }

  const moviePlan = buildVideoArtifactPlan(draft, movieVideo);
  const movieNfo = buildVideoNfo(movieVideo);

  return (
    <div className="movie-grid-layout">
      <section className="movie-form-panel">
        <div className="column-header">
          <Text className="ui-label">Movie metadata</Text>
        </div>

        <Space direction="vertical" size={12} className="u-w-full">
          <div>
            <Text className="ui-label">Movie title</Text>
            <Input
              value={movieVideo.movieDetails.title}
              onChange={(event) => {
                onChange(
                  updateVideoInDraft(draft, movieVideo.videoId, (video) => {
                    if (video.videoKind !== "MOVIE") {
                      return video;
                    }

                    return {
                      ...video,
                      movieDetails: {
                        ...video.movieDetails,
                        title: event.target.value,
                      },
                    };
                  }),
                );
              }}
            />
          </div>

          <div>
            <Text className="ui-label">Movie year</Text>
            <InputNumber
              min={1900}
              max={3000}
              className="u-w-full"
              value={movieVideo.movieDetails.year}
              onChange={(value) => {
                onChange(
                  updateVideoInDraft(draft, movieVideo.videoId, (video) => {
                    if (video.videoKind !== "MOVIE") {
                      return video;
                    }

                    return {
                      ...video,
                      movieDetails: {
                        ...video.movieDetails,
                        year: value ?? undefined,
                      },
                    };
                  }),
                );
              }}
            />
          </div>

          <div>
            <Text className="ui-label">Description</Text>
            <Input.TextArea
              rows={6}
              value={movieVideo.description}
              onChange={(event) => {
                onChange(
                  updateVideoInDraft(draft, movieVideo.videoId, (video) => ({
                    ...video,
                    description: event.target.value,
                  })),
                );
              }}
            />
          </div>

          <div>
            <Text className="ui-label">Treatment mode</Text>
            <Select
              value={draft.treatmentMode}
              options={treatmentOptions(draft.sourceKind)}
              onChange={(nextTreatment) => {
                const nextDraft = remapDraftForTreatment(draft, nextTreatment);
                onChange(nextDraft);
                onUnsortedVideoIdsChange(new Set());
              }}
              className="u-w-full"
            />
          </div>
        </Space>
      </section>

      <section className="movie-preview-panel">
        <div className="column-header">
          <Text className="ui-label">Output preview</Text>
        </div>

        <Space direction="vertical" size={12} className="u-w-full">
          <div>
            <Text className="meta-field-label ui-label">
              Generated filename
            </Text>
            <div className="code-chip movie-code-chip">{moviePlan.mediaPreviewRelativePath}</div>
          </div>

          <div>
            <Text className="meta-field-label ui-label">
              NFO XML
            </Text>
            <pre className="xml-preview">{movieNfo}</pre>
          </div>

          <div>
            <Text className="meta-field-label ui-label">
              Thumbnail
            </Text>
            {movieVideo.thumbnailUrl ? (
              <Image
                src={getThumbnailProxyUrl(movieVideo.thumbnailUrl)}
                alt={movieVideo.originalTitle}
                width={260}
                height={146}
                className="u-img-cover-r8"
                preview={false}
              />
            ) : (
              <Text type="secondary">No thumbnail available</Text>
            )}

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
          </div>
        </Space>
      </section>
    </div>
  );
};
