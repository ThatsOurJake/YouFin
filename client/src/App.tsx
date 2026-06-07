import { type ProjectSubmission, projectSubmissionSchema } from "@yt/shared";
import {
  Button,
  Card,
  ConfigProvider,
  Input,
  Layout,
  Menu,
  Modal,
  message,
  Space,
  Typography,
} from "antd";
import { useEffect, useState } from "react";
import {
  Navigate,
  Route,
  Routes,
  useLocation,
  useNavigate,
} from "react-router-dom";
import { fetchMetadata, submitProject } from "./api/api-client";
import { type FetchStatus, FetchStatusBox } from "./components/FetchStatusBox";
import { JobsHistoryScreen } from "./components/JobsHistoryScreen";
import { MetadataEditor } from "./components/MetadataEditor";
import { ReviewScreen } from "./components/ReviewScreen";
import {
  createDraftFromMetadata,
  withFallbackEpisodeNumbers,
} from "./utils/draft-builder";
import "./App.css";

const { Header, Content } = Layout;

const firstValidationError = (
  error: ReturnType<typeof projectSubmissionSchema.safeParse>,
) => {
  if (error.success) {
    return undefined;
  }

  const flattened = error.error.flatten();
  const firstFormError = Object.values(flattened.fieldErrors)
    .flat()
    .find(Boolean);
  const firstRootError = flattened.formErrors.find(Boolean);
  return firstFormError || firstRootError;
};

const App = () => {
  const [sourceUrl, setSourceUrl] = useState("");
  const [draft, setDraft] = useState<ProjectSubmission | null>(null);
  const [isReviewModalOpen, setIsReviewModalOpen] = useState(false);
  const [isFetchingMetadata, setIsFetchingMetadata] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [fetchStatus, setFetchStatus] = useState<FetchStatus>("IDLE");
  const [fetchError, setFetchError] = useState<string | undefined>(undefined);
  const [messageApi, messageContext] = message.useMessage();
  const location = useLocation();
  const navigate = useNavigate();

  const currentRoute = location.pathname.startsWith("/jobs")
    ? "/jobs"
    : "/input";

  useEffect(() => {
    if (!draft) {
      return;
    }

    const beforeUnloadHandler = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };

    window.addEventListener("beforeunload", beforeUnloadHandler);
    return () => {
      window.removeEventListener("beforeunload", beforeUnloadHandler);
    };
  }, [draft]);

  const submitForReview = () => {
    if (!draft) {
      return;
    }

    const normalizedDraft = withFallbackEpisodeNumbers(draft);
    const validation = projectSubmissionSchema.safeParse(normalizedDraft);

    if (!validation.success) {
      messageApi.error(
        firstValidationError(validation) || "Project validation failed",
      );
      return;
    }

    setDraft(validation.data);
    setIsReviewModalOpen(true);
  };

  const handleSubmit = async () => {
    if (!draft) {
      return;
    }

    const validation = projectSubmissionSchema.safeParse(
      withFallbackEpisodeNumbers(draft),
    );

    if (!validation.success) {
      messageApi.error(
        firstValidationError(validation) || "Project validation failed",
      );
      return;
    }

    try {
      setIsSubmitting(true);
      await submitProject(validation.data);
      messageApi.success("Project queued successfully");
      setIsReviewModalOpen(false);
      setDraft(null);
      setFetchStatus("IDLE");
      setFetchError(undefined);
      navigate("/jobs");
    } catch (error) {
      messageApi.error(
        error instanceof Error ? error.message : "Failed to submit project",
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <ConfigProvider
      theme={{
        token: {
          colorPrimary: "#0f766e",
          borderRadius: 10,
          fontFamily: "Space Grotesk, Avenir Next, sans-serif",
        },
      }}
    >
      {messageContext}
      <Layout className="app-shell">
        <Header className="app-header">
          <div className="brand">
            <span className="brand-kicker">Workflow</span>
            <Typography.Title level={3}>YouFin</Typography.Title>
          </div>
          <Menu
            mode="horizontal"
            selectedKeys={[currentRoute]}
            items={[
              { key: "/input", label: "Input / Review" },
              { key: "/jobs", label: "Jobs" },
            ]}
            onClick={({ key }) => {
              if (draft && currentRoute === "/input" && key !== "/input") {
                const shouldLeave = window.confirm(
                  "Metadata loaded. Leave page and keep working draft in memory?",
                );

                if (!shouldLeave) {
                  return;
                }
              }

              navigate(key);
            }}
            className="main-menu"
          />
        </Header>

        <Content className="app-content">
          <Routes>
            <Route path="/" element={<Navigate to="/input" replace />} />
            <Route
              path="/input"
              element={
                <Space direction="vertical" size={16} style={{ width: "100%" }}>
                  <Card className="glass-card" variant="borderless">
                    <Space.Compact style={{ width: "100%" }}>
                      <Input
                        size="large"
                        placeholder="Paste a YouTube video or playlist URL"
                        value={sourceUrl}
                        onChange={(event) => setSourceUrl(event.target.value)}
                      />
                      <Button
                        size="large"
                        type="primary"
                        loading={isFetchingMetadata}
                        onClick={async () => {
                          if (!sourceUrl.trim()) {
                            messageApi.error("Please enter a URL first");
                            return;
                          }

                          if (draft) {
                            const shouldReset = window.confirm(
                              "Loading metadata for a new URL will clear your current draft. Continue?",
                            );

                            if (!shouldReset) {
                              return;
                            }

                            setDraft(null);
                            setIsReviewModalOpen(false);
                          }

                          try {
                            setIsFetchingMetadata(true);
                            setFetchStatus("FETCHING");
                            setFetchError(undefined);
                            const metadata = await fetchMetadata(
                              sourceUrl.trim(),
                            );
                            setDraft(
                              createDraftFromMetadata(
                                sourceUrl.trim(),
                                metadata,
                              ),
                            );
                            setIsReviewModalOpen(false);
                            setFetchStatus("DRAFT_LOADED");
                            messageApi.success(
                              "Metadata extracted successfully",
                            );
                          } catch (error) {
                            setFetchStatus("ERROR");
                            setFetchError(
                              error instanceof Error
                                ? error.message
                                : "Failed to extract metadata",
                            );
                            messageApi.error(
                              error instanceof Error
                                ? error.message
                                : "Failed to extract metadata",
                            );
                          } finally {
                            setIsFetchingMetadata(false);
                          }
                        }}
                      >
                        Fetch Metadata
                      </Button>
                    </Space.Compact>
                  </Card>

                  <FetchStatusBox
                    status={fetchStatus}
                    errorMessage={fetchError}
                  />

                  {draft && (
                    <>
                      <MetadataEditor draft={draft} onChange={setDraft} />
                      <Button
                        size="large"
                        type="primary"
                        onClick={submitForReview}
                      >
                        Review Plan
                      </Button>
                    </>
                  )}

                  <Modal
                    title="Review Project Plan"
                    open={isReviewModalOpen && Boolean(draft)}
                    width={1100}
                    okText="Proceed"
                    cancelText="Back to edits"
                    okButtonProps={{ loading: isSubmitting }}
                    onOk={() => {
                      void handleSubmit();
                    }}
                    onCancel={() => setIsReviewModalOpen(false)}
                    className="review-modal"
                    destroyOnHidden
                  >
                    {draft ? <ReviewScreen draft={draft} /> : null}
                  </Modal>
                </Space>
              }
            />
            <Route path="/jobs" element={<JobsHistoryScreen />} />
          </Routes>
        </Content>
      </Layout>
    </ConfigProvider>
  );
};

export default App;
