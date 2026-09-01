import type { ProjectSubmission } from "@yt/shared";
import { Button, Image, Input, Space, Tag, Typography } from "antd";
import { getThumbnailProxyUrl } from "../../api/api-client";
import { getSeasonFolderName, getSeasonLabel } from "../../utils/draft-builder";

const { Text } = Typography;

type EpisodeVideo = Extract<
  ProjectSubmission["videos"][number],
  { videoKind: "EPISODE" }
>;

interface EpisodesColumnProps {
  activeSeasonNumber: number | null;
  activeSeasonTitle: string;
  draft: ProjectSubmission;
  editedEpisodeIds: Set<string>;
  seasonEpisodes: EpisodeVideo[];
  seasonNumbers: number[];
  selectedEpisodeId: string | null;
  selectedUnsortedIds: Set<string>;
  unsortedVideos: ProjectSubmission["videos"];
  onAssignToSeason: (seasonNumber: number) => void;
  onAssignToNewSeason: () => void;
  onMassRenameOpen: () => void;
  onRemoveSeason: (seasonNumber: number) => void;
  onSeasonDescriptionChange: (description: string) => void;
  onSeasonFolderNameChange: (folderName: string) => void;
  onSeasonLabelChange: (label: string) => void;
  onSelectedEpisodeChange: (videoId: string) => void;
  onSelectedUnsortedIdsChange: (videoIds: Set<string>) => void;
  onShowUnsorted: () => void;
  onToggleUnsorted: (videoId: string) => void;
}

export const EpisodesColumn = ({
  activeSeasonNumber,
  activeSeasonTitle,
  draft,
  editedEpisodeIds,
  seasonEpisodes,
  seasonNumbers,
  selectedEpisodeId,
  selectedUnsortedIds,
  unsortedVideos,
  onAssignToSeason,
  onAssignToNewSeason,
  onMassRenameOpen,
  onRemoveSeason,
  onSeasonDescriptionChange,
  onSeasonFolderNameChange,
  onSeasonLabelChange,
  onSelectedEpisodeChange,
  onSelectedUnsortedIdsChange,
  onShowUnsorted,
  onToggleUnsorted,
}: EpisodesColumnProps) => (
  <section className="episodes-column">
    {activeSeasonNumber === null ? (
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
              onSelectedUnsortedIdsChange(
                selectedUnsortedIds.size === unsortedVideos.length
                  ? new Set()
                  : new Set(unsortedVideos.map((video) => video.videoId)),
              );
            }}
          >
            Select all
          </Button>
        </div>

        {selectedUnsortedIds.size > 0 && (
          <div className="unsorted-action-bar">
            <Text strong className="u-mr-sm">{selectedUnsortedIds.size} selected</Text>
            <Space size={6} wrap>
              <Button size="small" onClick={() => onAssignToSeason(0)}>
                Move to Specials
              </Button>
              {seasonNumbers.filter((seasonNumber) => seasonNumber !== 0).map((seasonNumber) => (
                <Button key={seasonNumber} size="small" onClick={() => onAssignToSeason(seasonNumber)}>
                  {`Move to S${seasonNumber}`}
                </Button>
              ))}
              <Button size="small" type="primary" onClick={onAssignToNewSeason}>
                Move to new season
              </Button>
            </Space>
          </div>
        )}

        <div className="unsorted-list">
          {unsortedVideos.map((video) => (
            <label
              key={video.videoId}
              className={selectedUnsortedIds.has(video.videoId) ? "unsorted-card selected" : "unsorted-card"}
            >
              <input
                type="checkbox"
                checked={selectedUnsortedIds.has(video.videoId)}
                onChange={() => onToggleUnsorted(video.videoId)}
              />
              {video.thumbnailUrl ? (
                <Image src={getThumbnailProxyUrl(video.thumbnailUrl)} alt={video.originalTitle} width={96} height={54} className="u-img-cover-r6" preview={false} />
              ) : <div className="thumb-placeholder" />}
              <div className="unsorted-copy">
                <Text>{video.originalTitle}</Text>
                <Text type="secondary" className="u-text-11">{video.uploadedAt ?? "Unknown date"}</Text>
              </div>
            </label>
          ))}
        </div>
      </>
    ) : (
      <>
        <div className="column-header season-header-block">
          <Text className="ui-label">{activeSeasonTitle}</Text>
          <Button danger size="small" onClick={() => onRemoveSeason(activeSeasonNumber)}>
            Remove season
          </Button>
        </div>
        {draft.seriesDetails && (
          <div className="season-settings-panel">
            <Text className="ui-label">Season label</Text>
            <Input value={draft.seriesDetails.seasonNames?.[activeSeasonNumber.toString()] ?? getSeasonLabel(activeSeasonNumber)} onChange={(event) => onSeasonLabelChange(event.target.value)} />
            <Text className="ui-label u-mt-md">NFO folder name</Text>
            <Input value={draft.seriesDetails.seasonFolderNames?.[activeSeasonNumber.toString()] ?? getSeasonFolderName(activeSeasonNumber)} onChange={(event) => onSeasonFolderNameChange(event.target.value)} />
            <Text className="ui-label u-mt-md">Season description</Text>
            <Input.TextArea rows={3} value={draft.seriesDetails.seasonDescriptions?.[activeSeasonNumber.toString()] ?? ""} onChange={(event) => onSeasonDescriptionChange(event.target.value)} />
            <Button className="season-mass-rename-button" onClick={onMassRenameOpen}>
              Mass rename episode fields
            </Button>
          </div>
        )}

        <div className="season-list-episodes">
          {seasonEpisodes.map((video) => (
            <button
              type="button"
              key={video.videoId}
              className={selectedEpisodeId === video.videoId ? "episode-row selected" : "episode-row"}
              onClick={() => onSelectedEpisodeChange(video.videoId)}
            >
              <span className="episode-number">{`E${video.episodeDetails.episodeNumber.toString().padStart(2, "0")}`}</span>
              {video.thumbnailUrl ? (
                <Image src={getThumbnailProxyUrl(video.thumbnailUrl)} alt={video.originalTitle} width={80} height={45} className="u-img-cover-r6" preview={false} />
              ) : <div className="thumb-placeholder small" />}
              <span className="episode-title">{video.episodeDetails.episodeTitle}</span>
              {editedEpisodeIds.has(video.videoId) && <Tag color="success" bordered={false}>Edited</Tag>}
            </button>
          ))}
        </div>

        <Button type="dashed" block onClick={onShowUnsorted}>
          Move more videos into this season
        </Button>
      </>
    )}
  </section>
);
