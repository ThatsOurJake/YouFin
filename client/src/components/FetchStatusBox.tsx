import { Typography } from "antd";

const { Text } = Typography;

export type FetchStatus = "IDLE" | "DRAFT_LOADED" | "FETCHING" | "ERROR";

interface FetchStatusBoxProps {
  status: FetchStatus;
  errorMessage?: string;
}

export const FetchStatusBox = ({
  status,
  errorMessage,
}: FetchStatusBoxProps) => {
  if (status === "FETCHING") {
    return (
      <div className="fetch-status-inline info">
        <span className="fetch-dot" />
        <Text type="secondary" className="u-text-11">
          Fetching metadata...
        </Text>
      </div>
    );
  }

  if (status === "DRAFT_LOADED") {
    return (
      <div className="fetch-status-inline success">
        <span className="fetch-dot" />
        <Text type="secondary" className="u-text-11">
          Metadata loaded
        </Text>
      </div>
    );
  }

  if (status === "ERROR") {
    return (
      <div className="fetch-status-inline error">
        <span className="fetch-dot" />
        <Text type="secondary" className="u-text-11">
          {errorMessage ?? "Metadata fetch failed"}
        </Text>
      </div>
    );
  }

  return null;
};
