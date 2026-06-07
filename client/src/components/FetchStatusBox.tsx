import { Alert } from "antd";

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
      <Alert
        type="info"
        showIcon
        message="Fetching metadata"
        description="Collecting metadata from URL. Existing editor state cleared for new fetch."
      />
    );
  }

  if (status === "DRAFT_LOADED") {
    return (
      <Alert
        type="success"
        showIcon
        message="Metadata loaded"
        description="Editor ready. You can regroup seasons, edit fields, and open review modal."
      />
    );
  }

  if (status === "ERROR") {
    return (
      <Alert
        type="error"
        showIcon
        message="Metadata fetch failed"
        description={errorMessage ?? "Could not fetch metadata for provided URL."}
      />
    );
  }

  return (
    <Alert
      type="info"
      showIcon
      message="Ready for URL input"
      description="Paste single video or playlist URL, then fetch metadata to start editing."
    />
  );
};
