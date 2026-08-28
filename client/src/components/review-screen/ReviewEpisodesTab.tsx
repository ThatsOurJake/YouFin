import { buildVideoArtifactPlan, type ProjectSubmission } from "@yt/shared";
import { Checkbox, Divider, Space, Tag, Typography } from "antd";
import { getSeasonLabel } from "../../utils/draft-builder";
import type { EpisodeVideo } from "./shared";

const { Text } = Typography;

interface ReviewEpisodesTabProps {
  draft: ProjectSubmission;
  assignedBySeason: Array<[number, EpisodeVideo[]]>;
  unsortedEpisodes: EpisodeVideo[];
  includedVideoIds: Set<string>;
  onToggleIncluded: (videoId: string, checked: boolean) => void;
}

export const ReviewEpisodesTab = ({
  draft,
  assignedBySeason,
  unsortedEpisodes,
  includedVideoIds,
  onToggleIncluded,
}: ReviewEpisodesTabProps) => (
  <div className="review-tab-panel">
    {assignedBySeason.map(([seasonNumber, episodes]) => (
      <div key={seasonNumber} className="review-season-group">
        <Text className="ui-section-kicker" type="secondary">
          {draft.seriesDetails?.seasonNames?.[seasonNumber.toString()] ??
            getSeasonLabel(seasonNumber)}
        </Text>
        <div className="review-episode-list">
          {episodes
            .sort(
              (left, right) =>
                left.episodeDetails.episodeNumber -
                right.episodeDetails.episodeNumber,
            )
            .map((episode) => {
              const plan = buildVideoArtifactPlan(draft, episode);

              return (
                <div key={episode.videoId} className="review-episode-row">
                  <Checkbox
                    checked={includedVideoIds.has(episode.videoId)}
                    onChange={(event) => {
                      onToggleIncluded(episode.videoId, event.target.checked);
                    }}
                  />
                  <div className="review-episode-copy">
                    <Space size={8} align="center">
                      <Tag color="#6d28d9" bordered={false}>
                        {`S${episode.episodeDetails.seasonNumber} E${episode.episodeDetails.episodeNumber}`}
                      </Tag>
                      <Text>{episode.episodeDetails.episodeTitle}</Text>
                    </Space>
                    <div className="review-code-lines">
                      <code>{plan.mediaPreviewRelativePath}</code>
                      <code>{plan.nfoRelativePath}</code>
                      {plan.thumbnailRelativePath && (
                        <code>{plan.thumbnailRelativePath}</code>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
        </div>
      </div>
    ))}

    {unsortedEpisodes.length > 0 && (
      <>
        <Divider />

        <div className="review-unsorted-section">
          <Text strong className="review-unsorted-title">
            Unsorted
          </Text>
          <Text type="secondary" className="u-block u-text-11">
            These videos will be skipped by default unless checked.
          </Text>

          <div className="review-episode-list muted">
            {unsortedEpisodes.map((episode) => {
              const plan = buildVideoArtifactPlan(draft, episode);

              return (
                <div key={episode.videoId} className="review-episode-row unsorted">
                  <Checkbox
                    checked={includedVideoIds.has(episode.videoId)}
                    onChange={(event) => {
                      onToggleIncluded(episode.videoId, event.target.checked);
                    }}
                  />
                  <div className="review-episode-copy">
                    <Text>{episode.originalTitle}</Text>
                    <div className="review-code-lines">
                      <code>{plan.mediaPreviewRelativePath}</code>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </>
    )}
  </div>
);
