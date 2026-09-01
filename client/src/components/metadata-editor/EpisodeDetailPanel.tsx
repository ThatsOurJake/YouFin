import { buildVideoArtifactPlan, type ProjectSubmission } from "@yt/shared";
import { Button, Divider, Empty, Flex, Image, Input, InputNumber, Space, Typography } from "antd";
import { getThumbnailProxyUrl } from "../../api/api-client";

const { Text } = Typography;

type EpisodeVideo = Extract<
  ProjectSubmission["videos"][number],
  { videoKind: "EPISODE" }
>;

interface EpisodeDetailPanelProps {
  draft: ProjectSubmission;
  selectedEpisode: EpisodeVideo | null;
  onEpisodeChange: (updater: (video: EpisodeVideo) => EpisodeVideo) => void;
  onMoveToSpecials: () => void;
  onMoveToUnsorted: () => void;
  onSeasonNumberChange: (seasonNumber: number) => void;
}

export const EpisodeDetailPanel = ({
  draft,
  selectedEpisode,
  onEpisodeChange,
  onMoveToSpecials,
  onMoveToUnsorted,
  onSeasonNumberChange,
}: EpisodeDetailPanelProps) => {
  if (!selectedEpisode) {
    return (
      <div className="detail-empty-state">
        <Empty description="Select an episode to edit details" />
      </div>
    );
  }

  return (
    <div className="detail-editor-body">
      <Flex justify="space-between" align="center" className="detail-header-row">
        <Text className="ui-label">
          {`S${selectedEpisode.episodeDetails.seasonNumber} E${selectedEpisode.episodeDetails.episodeNumber}`}
        </Text>
        <Space size={0}>
          {selectedEpisode.episodeDetails.seasonNumber !== 0 && (
            <Button size="small" type="text" onClick={onMoveToSpecials}>
              Move to Specials
            </Button>
          )}
          <Button size="small" danger type="text" onClick={onMoveToUnsorted}>
            Move to Unsorted
          </Button>
        </Space>
      </Flex>

      <Text className="ui-label">Episode title</Text>
      <Input
        value={selectedEpisode.episodeDetails.episodeTitle}
        onChange={(event) => {
          onEpisodeChange((video) => ({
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
            onChange={(value) => onSeasonNumberChange(value ?? 1)}
          />
        </div>

        <div>
          <Text className="ui-label">Episode number</Text>
          <InputNumber
            min={1}
            className="u-w-full"
            value={selectedEpisode.episodeDetails.episodeNumber}
            onChange={(value) => {
              onEpisodeChange((video) => ({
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

      {selectedEpisode.episodeDetails.seasonNumber === 0 && (
        <div className="detail-grid-two">
          <div>
            <Text className="ui-label">Airs before season</Text>
            <InputNumber
              min={0}
              className="u-w-full"
              value={selectedEpisode.episodeDetails.displaySeasonNumber}
              onChange={(value) => {
                onEpisodeChange((video) => ({
                  ...video,
                  episodeDetails: {
                    ...video.episodeDetails,
                    displaySeasonNumber: value ?? undefined,
                  },
                }));
              }}
            />
          </div>

          <div>
            <Text className="ui-label">Airs before episode</Text>
            <InputNumber
              min={1}
              className="u-w-full"
              value={selectedEpisode.episodeDetails.displayEpisodeNumber}
              onChange={(value) => {
                onEpisodeChange((video) => ({
                  ...video,
                  episodeDetails: {
                    ...video.episodeDetails,
                    displayEpisodeNumber: value ?? undefined,
                  },
                }));
              }}
            />
          </div>
        </div>
      )}

      <Text className="ui-label">Description</Text>
      <Input.TextArea
        rows={6}
        value={selectedEpisode.description}
        onChange={(event) => {
          onEpisodeChange((video) => ({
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
  );
};
