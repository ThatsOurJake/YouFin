import {
  buildSeasonNfo,
  buildTvShowNfo,
  buildVideoArtifactPlan,
  buildVideoNfo,
  type ProjectSubmission,
} from "@yt/shared";
import { Card, Col, Divider, Row, Space, Tag, Typography } from "antd";

const { Text, Title } = Typography;

interface ReviewScreenProps {
  draft: ProjectSubmission;
}

export const ReviewScreen = ({ draft }: ReviewScreenProps) => {
  const tvShowNfo =
    draft.treatmentMode !== "MOVIE" ? buildTvShowNfo(draft) : undefined;
  const seasonNumbers = draft.videos
    .filter((video) => video.videoKind === "EPISODE")
    .map((video) => video.episodeDetails.seasonNumber)
    .filter((value, index, values) => values.indexOf(value) === index)
    .sort((left, right) => left - right);

  return (
    <Space direction="vertical" size={16} style={{ width: "100%" }}>
      {tvShowNfo && (
        <Card
          title="Series NFO Preview"
          className="glass-card"
          variant="borderless"
        >
          <pre className="nfo-preview">{tvShowNfo}</pre>
          {seasonNumbers.length > 0 && (
            <>
              <Divider />
              <Text strong>Season NFO Files</Text>
              {seasonNumbers.map((seasonNumber) => (
                <div key={seasonNumber}>
                  <Text>{`Season ${seasonNumber}`}</Text>
                  <pre className="nfo-preview">
                    {buildSeasonNfo(
                      seasonNumber,
                      draft.seriesDetails?.seasonNames?.[
                      seasonNumber.toString()
                      ] ?? draft.seriesDetails?.seasonName,
                    )}
                  </pre>
                </div>
              ))}
            </>
          )}
        </Card>
      )}

      {draft.videos.map((video, index) => {
        const artifactPlan = buildVideoArtifactPlan(draft, video);
        const nfoContent = buildVideoNfo(video);

        return (
          <Card
            key={video.videoId}
            title={
              <Space>
                <span>{`Video ${index + 1}`}</span>
                <Tag color={video.videoKind === "MOVIE" ? "blue" : "green"}>
                  {video.videoKind}
                </Tag>
              </Space>
            }
            className="glass-card"
            variant="borderless"
          >
            <Row gutter={[16, 16]}>
              <Col xs={24} md={12}>
                <Title level={5}>Planned media output</Title>
                <Text code>{artifactPlan.mediaPreviewRelativePath}</Text>
              </Col>
              <Col xs={24} md={12}>
                <Title level={5}>Planned NFO output</Title>
                <Text code>{artifactPlan.nfoRelativePath}</Text>
              </Col>
              {artifactPlan.thumbnailRelativePath && (
                <Col xs={24}>
                  <Title level={5}>Planned thumbnail output</Title>
                  <Text code>{artifactPlan.thumbnailRelativePath}</Text>
                </Col>
              )}
              <Col xs={24}>
                <Title level={5}>NFO preview</Title>
                <pre className="nfo-preview">{nfoContent}</pre>
              </Col>
            </Row>
          </Card>
        );
      })}
    </Space>
  );
};
