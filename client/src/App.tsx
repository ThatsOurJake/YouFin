import { type ProjectSubmission, projectSubmissionSchema } from "@yt/shared";
import {
  Button,
  ConfigProvider,
  Input,
  Layout,
  Menu,
  Modal,
  message,
  Space,
  Tag,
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
import {
  fetchMetadata,
  MetadataFetchError,
  submitProject,
} from "./api/api-client";
import { type FetchStatus, FetchStatusBox } from "./components/FetchStatusBox";
import { JobsHistoryScreen } from "./components/JobsHistoryScreen";
import { MetadataEditor } from "./components/MetadataEditor";
import { ReviewScreen } from "./components/ReviewScreen";
import { SettingsScreen } from "./components/SettingsScreen";
import {
  createDraftFromMetadata,
  mergeMetadataIntoDraft,
  withFallbackEpisodeNumbers,
} from "./utils/draft-builder";
import {
  readCachedPlaylistMetadata,
  writeCachedPlaylistMetadata,
} from "./utils/playlist-session-cache";
import "./App.css";

const { Header, Content, Footer } = Layout;

const SAVED_DRAFT_KEY = "youfin.savedDraft.v1";

interface SavedDraft {
  draft: ProjectSubmission;
  unsortedVideoIds: string[];
}

const getSortedAndUnsortedCounts = (
  draft: ProjectSubmission | null,
  unsortedVideoIds: Set<string>,
) => {
  if (!draft) {
    return {
      sortedCount: 0,
      unsortedCount: 0,
    };
  }

  if (draft.treatmentMode === "MOVIE") {
    return {
      sortedCount: draft.videos.length,
      unsortedCount: 0,
    };
  }

  return {
    sortedCount: draft.videos.length - unsortedVideoIds.size,
    unsortedCount: unsortedVideoIds.size,
  };
};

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
  const [unsortedVideoIds, setUnsortedVideoIds] = useState<Set<string>>(
    new Set(),
  );
  const [includedVideoIds, setIncludedVideoIds] = useState<Set<string>>(
    new Set(),
  );
  const [isReviewModalOpen, setIsReviewModalOpen] = useState(false);
  const [isFetchingMetadata, setIsFetchingMetadata] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [fetchStatus, setFetchStatus] = useState<FetchStatus>("IDLE");
  const [fetchError, setFetchError] = useState<string | undefined>(undefined);
  const [fetchErrorCode, setFetchErrorCode] = useState<
    "COOKIES_REQUIRED" | undefined
  >(undefined);
  const [messageApi, messageContext] = message.useMessage();
  const location = useLocation();
  const navigate = useNavigate();

  const currentRoute = location.pathname.startsWith("/jobs")
    ? "/jobs"
    : location.pathname.startsWith("/settings")
      ? "/settings"
      : "/input";
  const isInputRoute = currentRoute === "/input";
  const { sortedCount, unsortedCount } = getSortedAndUnsortedCounts(
    draft,
    unsortedVideoIds,
  );
  const skippedCount = unsortedCount;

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

  useEffect(() => {
    try {
      const savedValue = localStorage.getItem(SAVED_DRAFT_KEY);

      if (!savedValue) {
        return;
      }

      const savedDraft = JSON.parse(savedValue) as SavedDraft;
      const validation = projectSubmissionSchema.safeParse(savedDraft.draft);

      if (!validation.success || !Array.isArray(savedDraft.unsortedVideoIds)) {
        localStorage.removeItem(SAVED_DRAFT_KEY);
        return;
      }

      const draftVideoIds = new Set(
        validation.data.videos.map((video) => video.videoId),
      );
      setDraft(validation.data);
      setSourceUrl(validation.data.sourceUrl);
      setUnsortedVideoIds(
        new Set(
          savedDraft.unsortedVideoIds.filter((videoId) =>
            draftVideoIds.has(videoId),
          ),
        ),
      );
      setFetchStatus("DRAFT_LOADED");
    } catch {
      localStorage.removeItem(SAVED_DRAFT_KEY);
    }
  }, []);

  const submitForReview = () => {
    if (!draft) {
      return;
    }

    if (sortedCount === 0) {
      messageApi.warning("Assign at least one video before opening review");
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
    const assignedVideoIds = validation.data.videos
      .filter((video) => !unsortedVideoIds.has(video.videoId))
      .map((video) => video.videoId);
    setIncludedVideoIds(new Set(assignedVideoIds));
    setIsReviewModalOpen(true);
  };

  const handleSubmit = async () => {
    if (!draft) {
      return;
    }

    const filteredDraft = {
      ...draft,
      videos: draft.videos.filter((video) =>
        includedVideoIds.has(video.videoId),
      ),
    };

    if (filteredDraft.videos.length === 0) {
      messageApi.error("No episodes selected to process");
      return;
    }

    const validation = projectSubmissionSchema.safeParse(
      withFallbackEpisodeNumbers(filteredDraft),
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
      localStorage.removeItem(SAVED_DRAFT_KEY);
      setDraft(null);
      setUnsortedVideoIds(new Set());
      setIncludedVideoIds(new Set());
      setFetchStatus("IDLE");
      setFetchError(undefined);
      setFetchErrorCode(undefined);
      navigate("/jobs");
    } catch (error) {
      messageApi.error(
        error instanceof Error ? error.message : "Failed to submit project",
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSaveDraft = () => {
    if (!draft) {
      messageApi.info("No draft to save yet");
      return;
    }

    const payload = {
      draft,
      unsortedVideoIds: [...unsortedVideoIds],
      savedAt: new Date().toISOString(),
    };

    localStorage.setItem(SAVED_DRAFT_KEY, JSON.stringify(payload));
    messageApi.success("Draft saved locally");
  };

  return (
    <ConfigProvider
      theme={{
        token: {
          colorPrimary: "#6d28d9",
          colorInfo: "#7c3aed",
          colorSuccess: "#059669",
          colorWarning: "#d97706",
          colorError: "#dc2626",
          colorText: "#0f172a",
          colorTextSecondary: "#64748b",
          colorBorder: "#e2e8f0",
          colorBgContainer: "#f8fafc",
          colorFillTertiary: "#f1f5f9",
          borderRadius: 8,
          borderRadiusSM: 6,
          borderRadiusLG: 8,
          fontFamily:
            "-apple-system, BlinkMacSystemFont, 'Segoe UI', 'Noto Sans', sans-serif",
          fontSize: 14,
        },
        components: {
          Input: {
            borderRadius: 6,
            colorBgContainer: "#f8fafc",
          },
          Button: {
            borderRadius: 6,
          },
          Modal: {
            borderRadiusLG: 8,
          },
          Menu: {
            itemActiveBg: "transparent",
            itemHoverBg: "transparent",
            itemSelectedBg: "transparent",
            itemSelectedColor: "#7c3aed",
            itemColor: "#64748b",
          },
        },
      }}
    >
      {messageContext}
      <Layout className="app-shell">
        <Header className="app-header">
          <div className="brand">
            <Typography.Text className="brand-wordmark">YouFin</Typography.Text>
          </div>
          <Menu
            mode="horizontal"
            selectedKeys={[currentRoute]}
            items={[
              { key: "/input", label: "Input / Review" },
              { key: "/jobs", label: "Jobs" },
              { key: "/settings", label: "Settings" },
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
                <section className="input-screen">
                  <div className="fetch-section">
                    <div className="fetch-bar">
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

                          const trimmedSourceUrl = sourceUrl.trim();
                          const currentPlaylistDraft =
                            draft?.sourceKind === "PLAYLIST" &&
                            draft.sourceUrl === trimmedSourceUrl
                              ? { draft, unsortedVideoIds }
                              : null;

                          if (draft && !currentPlaylistDraft) {
                            const shouldReset = window.confirm(
                              "Loading metadata for a new URL will clear your current draft. Continue?",
                            );

                            if (!shouldReset) {
                              return;
                            }

                            setDraft(null);
                            setUnsortedVideoIds(new Set());
                            setIncludedVideoIds(new Set());
                            setIsReviewModalOpen(false);
                          }

                          try {
                            setIsFetchingMetadata(true);
                            setFetchStatus("FETCHING");
                            setFetchError(undefined);
                            setFetchErrorCode(undefined);
                            const cachedMetadata =
                              readCachedPlaylistMetadata(trimmedSourceUrl);
                            const metadata =
                              cachedMetadata ??
                              (await fetchMetadata(trimmedSourceUrl));

                            if (!cachedMetadata && metadata.sourceKind === "PLAYLIST") {
                              writeCachedPlaylistMetadata(trimmedSourceUrl, metadata);
                            }

                            if (currentPlaylistDraft && metadata.sourceKind === "PLAYLIST") {
                              const mergedDraft = mergeMetadataIntoDraft(
                                currentPlaylistDraft.draft,
                                currentPlaylistDraft.unsortedVideoIds,
                                metadata,
                              );
                              setDraft(mergedDraft.draft);
                              setUnsortedVideoIds(mergedDraft.unsortedVideoIds);
                            } else {
                              const createdDraft = createDraftFromMetadata(
                                trimmedSourceUrl,
                                metadata,
                              );
                              setDraft(createdDraft);
                              setUnsortedVideoIds(
                                createdDraft.treatmentMode === "MOVIE"
                                  ? new Set()
                                  : new Set(
                                    createdDraft.videos.map(
                                      (video) => video.videoId,
                                    ),
                                  ),
                              );
                            }
                            setIsReviewModalOpen(false);
                            setFetchStatus("DRAFT_LOADED");
                            messageApi.success(
                              cachedMetadata
                                ? "Playlist loaded from cache"
                                : currentPlaylistDraft && metadata.sourceKind === "PLAYLIST"
                                  ? "Playlist refreshed successfully"
                                : "Metadata extracted successfully",
                            );
                          } catch (error) {
                            setFetchStatus("ERROR");
                            setFetchError(
                              error instanceof Error
                                ? error.message
                                : "Failed to extract metadata",
                            );
                            setFetchErrorCode(
                              error instanceof MetadataFetchError
                                ? error.code
                                : undefined,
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
                    </div>
                    <FetchStatusBox
                      status={fetchStatus}
                      errorMessage={fetchError}
                      errorCode={fetchErrorCode}
                      onOpenSettings={() => navigate("/settings")}
                    />
                  </div>

                  <div className="editor-region">
                    {draft ? (
                      <MetadataEditor
                        draft={draft}
                        unsortedVideoIds={unsortedVideoIds}
                        onUnsortedVideoIdsChange={setUnsortedVideoIds}
                        onChange={setDraft}
                      />
                    ) : (
                      <div className="empty-main-state">
                        <Typography.Text type="secondary">
                          Paste a YouTube URL and fetch metadata to begin
                          organizing.
                        </Typography.Text>
                      </div>
                    )}
                  </div>

                  <Modal
                    title={null}
                    open={isReviewModalOpen && Boolean(draft)}
                    width={720}
                    footer={null}
                    centered
                    onCancel={() => setIsReviewModalOpen(false)}
                    className="review-modal"
                    destroyOnHidden
                  >
                    {draft ? (
                      <ReviewScreen
                        draft={draft}
                        unsortedVideoIds={unsortedVideoIds}
                        includedVideoIds={includedVideoIds}
                        onIncludedVideoIdsChange={setIncludedVideoIds}
                        onBackToEdits={() => setIsReviewModalOpen(false)}
                        onProceed={() => {
                          void handleSubmit();
                        }}
                        isSubmitting={isSubmitting}
                      />
                    ) : null}
                  </Modal>
                </section>
              }
            />
            <Route
              path="/jobs"
              element={
                <section className="jobs-screen">
                  <JobsHistoryScreen />
                </section>
              }
            />
            <Route
              path="/settings"
              element={
                <SettingsScreen
                  onPlaylistCacheClear={() => {
                    messageApi.success("Cached playlists cleared");
                  }}
                />
              }
            />
          </Routes>
        </Content>

        {isInputRoute && (
          <Footer className="app-footer">
            <Space size={8} className="footer-summary" wrap>
              <Typography.Text type="secondary">Sorted:</Typography.Text>
              <Tag bordered={false} color="green">
                {sortedCount}
              </Tag>
              <Typography.Text type="secondary">Unsorted:</Typography.Text>
              <Tag bordered={false} color="orange">
                {unsortedCount}
              </Tag>
              <Typography.Text type="secondary">Skipped:</Typography.Text>
              <Tag bordered={false} color="default">
                {skippedCount}
              </Tag>
            </Space>

            <Space>
              <Button
                onClick={handleSaveDraft}
                disabled={!isInputRoute || !draft}
              >
                Save Draft
              </Button>
              <Button
                type="primary"
                disabled={!isInputRoute || !draft || sortedCount === 0}
                onClick={submitForReview}
              >
                Review Plan
              </Button>
            </Space>
          </Footer>
        )}
      </Layout>
    </ConfigProvider>
  );
};

export default App;
