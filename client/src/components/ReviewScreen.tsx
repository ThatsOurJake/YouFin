import {
  buildSeasonNfoRelativePath,
  buildSeriesNfoRelativePath,
  buildTvShowNfo,
  buildVideoArtifactPlan,
  type ProjectSubmission,
} from "@yt/shared";
import { Button, Space, Tabs, Typography } from "antd";
import { useMemo } from "react";
import { ReviewEpisodesTab } from "./review-screen/ReviewEpisodesTab";
import { ReviewFileTreeTab } from "./review-screen/ReviewFileTreeTab";
import { ReviewNfoTab } from "./review-screen/ReviewNfoTab";
import {
  buildTreeLines,
  type EpisodeVideo,
  formatBytesEstimate,
} from "./review-screen/shared";

const { Text, Title } = Typography;

interface ReviewScreenProps {
  draft: ProjectSubmission;
  unsortedVideoIds: Set<string>;
  includedVideoIds: Set<string>;
  onIncludedVideoIdsChange: (next: Set<string>) => void;
  onBackToEdits: () => void;
  onProceed: () => void;
  isSubmitting: boolean;
}

export const ReviewScreen = ({
  draft,
  unsortedVideoIds,
  includedVideoIds,
  onIncludedVideoIdsChange,
  onBackToEdits,
  onProceed,
  isSubmitting,
}: ReviewScreenProps) => {
  const assignedEpisodes = useMemo(
    () =>
      draft.videos.filter(
        (video): video is EpisodeVideo =>
          video.videoKind === "EPISODE" && !unsortedVideoIds.has(video.videoId),
      ),
    [draft.videos, unsortedVideoIds],
  );

  const unsortedEpisodes = useMemo(
    () =>
      draft.videos.filter(
        (video): video is EpisodeVideo =>
          video.videoKind === "EPISODE" && unsortedVideoIds.has(video.videoId),
      ),
    [draft.videos, unsortedVideoIds],
  );

  const assignedBySeason = useMemo(() => {
    const bySeason = new Map<number, typeof assignedEpisodes>();

    for (const episode of assignedEpisodes) {
      const seasonNumber = episode.episodeDetails.seasonNumber;
      if (!bySeason.has(seasonNumber)) {
        bySeason.set(seasonNumber, []);
      }

      bySeason.get(seasonNumber)?.push(episode);
    }

    return [...bySeason.entries()].sort((left, right) => left[0] - right[0]);
  }, [assignedEpisodes]);

  const includedVideos = useMemo(
    () => draft.videos.filter((video) => includedVideoIds.has(video.videoId)),
    [draft.videos, includedVideoIds],
  );

  const includedEpisodes = useMemo(
    () =>
      includedVideos.filter(
        (video): video is EpisodeVideo => video.videoKind === "EPISODE",
      ),
    [includedVideos],
  );

  const selectedVideoCount = includedVideoIds.size;
  const skippedCount = draft.videos.length - selectedVideoCount;
  const totalSeconds = draft.videos
    .filter((video) => includedVideoIds.has(video.videoId))
    .reduce((sum, video) => sum + (video.durationSeconds ?? 0), 0);

  const toggleIncluded = (videoId: string, checked: boolean) => {
    const next = new Set(includedVideoIds);

    if (checked) {
      next.add(videoId);
    } else {
      next.delete(videoId);
    }

    onIncludedVideoIdsChange(next);
  };

  const tvShowNfo =
    draft.treatmentMode !== "MOVIE" ? buildTvShowNfo(draft) : undefined;
  const seasonNumbers = [
    ...new Set(
      includedEpisodes.map((video) => video.episodeDetails.seasonNumber),
    ),
  ].sort((left, right) => left - right);

  const fileTreeLines = useMemo(() => {
    const outputPaths = new Set<string>();

    for (const video of includedVideos) {
      const plan = buildVideoArtifactPlan(draft, video);
      outputPaths.add(plan.mediaPreviewRelativePath);
      outputPaths.add(plan.nfoRelativePath);

      if (plan.thumbnailRelativePath) {
        outputPaths.add(plan.thumbnailRelativePath);
      }
    }

    if (draft.treatmentMode !== "MOVIE" && draft.seriesDetails) {
      if (includedEpisodes.length > 0) {
        outputPaths.add(
          buildSeriesNfoRelativePath(
            draft.seriesDetails.title,
            draft.seriesDetails.year,
          ),
        );
      }

      for (const seasonNumber of seasonNumbers) {
        outputPaths.add(
          buildSeasonNfoRelativePath(
            draft.seriesDetails.title,
            seasonNumber,
            draft.seriesDetails.year,
            draft.seriesDetails.seasonFolderNames?.[seasonNumber.toString()],
          ),
        );
      }
    }

    return buildTreeLines(
      [...outputPaths].sort((left, right) => left.localeCompare(right)),
    );
  }, [draft, includedVideos, includedEpisodes, seasonNumbers]);

  const tabItems = [
    ...(draft.treatmentMode !== "MOVIE"
      ? [
        {
          key: "episodes",
          label: "Episodes",
          children: (
            <ReviewEpisodesTab
              draft={draft}
              assignedBySeason={assignedBySeason}
              unsortedEpisodes={unsortedEpisodes}
              includedVideoIds={includedVideoIds}
              onToggleIncluded={toggleIncluded}
            />
          ),
        },
      ]
      : []),
    {
      key: "nfo",
      label: "NFO files",
      children: (
        <ReviewNfoTab
          draft={draft}
          tvShowNfo={tvShowNfo}
          includedEpisodes={includedEpisodes}
          includedVideos={includedVideos}
          seasonNumbers={seasonNumbers}
        />
      ),
    },
    {
      key: "tree",
      label: "File tree",
      children: <ReviewFileTreeTab fileTreeLines={fileTreeLines} />,
    },
  ];

  return (
    <div className="review-screen-shell">
      <div className="review-modal-header">
        <Title level={4} className="u-m-0">
          Review project plan
        </Title>
        <Text type="secondary" className="u-text-11">
          {`${draft.seriesDetails?.title ?? "Project"} • ${draft.seriesDetails?.year ?? "No year"} • ${assignedEpisodes.length} assigned • ${unsortedEpisodes.length} unsorted`}
        </Text>
      </div>

      <Tabs
        defaultActiveKey={draft.treatmentMode === "MOVIE" ? "nfo" : "episodes"}
        className="review-tabs"
        items={tabItems}
      />

      <div className="review-modal-footer">
        <Space size={12} wrap>
          <Text type="secondary">{`Episodes: ${selectedVideoCount}`}</Text>
          <Text type="secondary">{`Skipped: ${skippedCount}`}</Text>
          <Text type="secondary">{`Estimated size: ${formatBytesEstimate(totalSeconds)}`}</Text>
        </Space>

        <Space>
          <Button onClick={onBackToEdits}>Back to edits</Button>
          <Button type="primary" loading={isSubmitting} onClick={onProceed}>
            Proceed
          </Button>
        </Space>
      </div>
    </div>
  );
};
