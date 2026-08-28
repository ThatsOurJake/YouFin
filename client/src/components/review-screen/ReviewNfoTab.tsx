/** biome-ignore-all lint/security/noDangerouslySetInnerHtml: We render pre-escaped XML preview content with syntax highlighting */

import {
  buildSeasonNfo,
  buildVideoArtifactPlan,
  buildVideoNfo,
  type ProjectSubmission,
} from "@yt/shared";
import { Typography } from "antd";
import { basename, type EpisodeVideo, xmlAsHighlightedHtml } from "./shared";

const { Text } = Typography;

interface ReviewNfoTabProps {
  draft: ProjectSubmission;
  tvShowNfo?: string;
  includedEpisodes: EpisodeVideo[];
  includedVideos: ProjectSubmission["videos"];
  seasonNumbers: number[];
}

export const ReviewNfoTab = ({
  draft,
  tvShowNfo,
  includedEpisodes,
  includedVideos,
  seasonNumbers,
}: ReviewNfoTabProps) => (
  <div className="review-tab-panel">
    {tvShowNfo && includedEpisodes.length > 0 && (
      <div>
        <Text className="u-text-11" type="secondary">
          tvshow.nfo
        </Text>
        <pre
          className="xml-preview"
          dangerouslySetInnerHTML={{ __html: xmlAsHighlightedHtml(tvShowNfo) }}
        />
      </div>
    )}

    {seasonNumbers.map((seasonNumber) => (
      <div key={seasonNumber}>
        <Text className="u-text-11" type="secondary">
          {seasonNumber === 0 ? "Specials (season.nfo)" : `Season ${seasonNumber}.nfo`}
        </Text>
        <pre
          className="xml-preview"
          dangerouslySetInnerHTML={{
            __html: xmlAsHighlightedHtml(
              buildSeasonNfo(
                seasonNumber,
                draft.seriesDetails?.seasonNames?.[seasonNumber.toString()],
                draft.seriesDetails?.seasonDescriptions?.[
                seasonNumber.toString()
                ],
              ),
            ),
          }}
        />
      </div>
    ))}

    {includedVideos.map((video) => {
      const plan = buildVideoArtifactPlan(draft, video);

      return (
        <div key={video.videoId}>
          <Text className="u-text-11" type="secondary">
            {basename(plan.nfoRelativePath)}
          </Text>
          <pre
            className="xml-preview"
            dangerouslySetInnerHTML={{
              __html: xmlAsHighlightedHtml(buildVideoNfo(video)),
            }}
          />
        </div>
      );
    })}
  </div>
);
