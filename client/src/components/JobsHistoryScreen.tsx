import type { ProjectJob, VideoJob } from "@yt/shared";
import {
  Alert,
  Button,
  Card,
  Empty,
  Modal,
  message,
  Space,
  Table,
  Tag,
  Typography,
} from "antd";
import type { ColumnsType } from "antd/es/table";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  fetchErrorLog,
  fetchProjects,
  openDownloadFolder,
} from "../api/api-client";

const POLL_INTERVAL_MS = 3000;

const projectStatusColorMap: Record<ProjectJob["status"], string> = {
  QUEUED: "gold",
  PROCESSING: "cyan",
  COMPLETE: "green",
  FAILED: "red",
  PARTIALLY_SUCCESSFUL: "orange",
};

const videoStatusColorMap: Record<VideoJob["status"], string> = {
  QUEUED: "gold",
  PROCESSING: "cyan",
  COMPLETE: "green",
  FAILED: "red",
};

export const JobsHistoryScreen = () => {
  const [projects, setProjects] = useState<ProjectJob[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorLogModalText, setErrorLogModalText] = useState<
    string | undefined
  >();
  const [isErrorLogModalOpen, setIsErrorLogModalOpen] = useState(false);
  const [messageApi, messageContext] = message.useMessage();

  const loadProjects = useCallback(async () => {
    try {
      const nextProjects = await fetchProjects();
      setProjects(nextProjects);
    } catch {
      messageApi.error("Failed to refresh jobs history");
    } finally {
      setIsLoading(false);
    }
  }, [messageApi]);

  useEffect(() => {
    void loadProjects();

    const intervalId = window.setInterval(() => {
      void loadProjects();
    }, POLL_INTERVAL_MS);

    return () => {
      window.clearInterval(intervalId);
    };
  }, [loadProjects]);

  const columns: ColumnsType<VideoJob> = useMemo(
    () => [
      {
        title: "Video",
        key: "title",
        render: (_, video) => video.originalTitle,
      },
      {
        title: "Type",
        key: "kind",
        render: (_, video) => <Tag>{video.videoKind}</Tag>,
      },
      {
        title: "Status",
        key: "status",
        render: (_, video) => (
          <Tag color={videoStatusColorMap[video.status]}>{video.status}</Tag>
        ),
      },
      {
        title: "Output",
        key: "output",
        render: (_, video) => video.outputRelativePath || "-",
      },
      {
        title: "Error",
        key: "error",
        render: (_, video) => {
          if (video.status !== "FAILED") {
            return "-";
          }

          return (
            <Button
              size="small"
              onClick={async () => {
                try {
                  const firstProject = projects.find(
                    (project) => project.projectId === video.projectId,
                  );

                  if (!firstProject) {
                    return;
                  }

                  const errorLog = await fetchErrorLog(
                    firstProject.projectId,
                    video.videoId,
                  );
                  setErrorLogModalText(errorLog);
                  setIsErrorLogModalOpen(true);
                } catch {
                  messageApi.error("Unable to load error log");
                }
              }}
            >
              View Log
            </Button>
          );
        },
      },
    ],
    [messageApi, projects],
  );

  return (
    <Space direction="vertical" size={16} style={{ width: "100%" }}>
      {messageContext}
      <Space>
        <Button
          onClick={async () => {
            try {
              await openDownloadFolder();
              messageApi.success(
                "Opened download folder in your file explorer",
              );
            } catch {
              messageApi.error("Failed to open download folder");
            }
          }}
        >
          Open Download Folder
        </Button>
      </Space>

      <Alert
        showIcon
        type="info"
        message="Polling enabled"
        description="This page automatically refreshes project and video statuses every few seconds."
      />

      {projects.length === 0 && !isLoading ? (
        <Card className="glass-card" variant="borderless">
          <Empty description="No projects submitted yet" />
        </Card>
      ) : (
        projects.map((project) => (
          <Card
            key={project.projectId}
            className="glass-card"
            variant="borderless"
            title={
              <Space>
                <Typography.Text strong>{project.projectId}</Typography.Text>
                <Tag color={projectStatusColorMap[project.status]}>
                  {project.status}
                </Tag>
              </Space>
            }
            extra={
              <Typography.Text type="secondary">
                {project.createdAt}
              </Typography.Text>
            }
          >
            <Table
              rowKey="videoId"
              loading={isLoading}
              columns={columns}
              dataSource={project.videos}
              pagination={false}
              size="small"
            />
          </Card>
        ))
      )}

      <Modal
        title="Worker Error Log"
        open={isErrorLogModalOpen}
        footer={null}
        width={900}
        onCancel={() => setIsErrorLogModalOpen(false)}
      >
        <pre className="nfo-preview">{errorLogModalText}</pre>
      </Modal>
    </Space>
  );
};
