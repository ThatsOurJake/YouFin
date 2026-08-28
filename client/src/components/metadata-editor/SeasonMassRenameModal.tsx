import type { ProjectSubmission } from "@yt/shared";
import {
  Alert,
  Checkbox,
  Flex,
  Input,
  Modal,
  Select,
  Space,
  Table,
  Typography,
} from "antd";
import { useEffect, useMemo, useState } from "react";
import {
  type SeasonMassRenameMode,
  type SeasonMassRenameOptions,
  type SeasonMassRenameTarget,
  previewSeasonMassRename,
} from "./shared";

const { Text } = Typography;

type EpisodeVideo = Extract<
  ProjectSubmission["videos"][number],
  { videoKind: "EPISODE" }
>;

interface SeasonMassRenameModalProps {
  draft: ProjectSubmission;
  seasonNumber: number;
  seasonEpisodes: EpisodeVideo[];
  open: boolean;
  onCancel: () => void;
  onApply: (options: SeasonMassRenameOptions) => void;
}

const targetOptions: Array<{ label: string; value: SeasonMassRenameTarget }> = [
  { label: "Episode title", value: "EPISODE_TITLE" },
  { label: "Episode description", value: "EPISODE_DESCRIPTION" },
];

const modeOptions: Array<{ label: string; value: SeasonMassRenameMode }> = [
  { label: "Simple replace", value: "SIMPLE" },
  { label: "Regex replace", value: "REGEX" },
];

export const SeasonMassRenameModal = ({
  draft,
  seasonNumber,
  seasonEpisodes,
  open,
  onCancel,
  onApply,
}: SeasonMassRenameModalProps) => {
  const [target, setTarget] = useState<SeasonMassRenameTarget>("EPISODE_TITLE");
  const [mode, setMode] = useState<SeasonMassRenameMode>("SIMPLE");
  const [findText, setFindText] = useState("");
  const [replaceText, setReplaceText] = useState("");
  const [caseInsensitive, setCaseInsensitive] = useState(true);
  const [selectedEpisodeIds, setSelectedEpisodeIds] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (!open) {
      return;
    }

    setSelectedEpisodeIds(new Set(seasonEpisodes.map((video) => video.videoId)));
  }, [open, seasonEpisodes]);

  const preview = useMemo(
    () =>
      previewSeasonMassRename(draft, {
        seasonNumber,
        target,
        mode,
        findText,
        replaceText,
        caseInsensitive,
        selectedEpisodeIds,
      }),
    [
      draft,
      seasonNumber,
      target,
      mode,
      findText,
      replaceText,
      caseInsensitive,
      selectedEpisodeIds,
    ],
  );

  const selectableRows = useMemo(
    () =>
      preview.rows.filter((row) => row.isChanged && !row.isInvalidResult).map((row) => row.videoId),
    [preview.rows],
  );

  const selectedApplicableRows = useMemo(
    () =>
      selectableRows.filter((videoId) => selectedEpisodeIds.has(videoId)),
    [selectableRows, selectedEpisodeIds],
  );

  const hasFindText = findText.trim().length > 0;
  const isApplyDisabled =
    !hasFindText ||
    Boolean(preview.errorMessage) ||
    selectedApplicableRows.length === 0;

  return (
    <Modal
      title={`Mass rename for Season ${seasonNumber}`}
      open={open}
      width={1100}
      onCancel={onCancel}
      okText="Apply Changes"
      okButtonProps={{ disabled: isApplyDisabled }}
      onOk={() => {
        onApply({
          seasonNumber,
          target,
          mode,
          findText,
          replaceText,
          caseInsensitive,
          selectedEpisodeIds: new Set(selectedApplicableRows),
        });
      }}
    >
      <Space direction="vertical" size={12} className="u-w-full">
        <Flex gap={10} wrap>
          <div className="season-rename-field">
            <Text className="ui-label">Target field</Text>
            <Select
              value={target}
              options={targetOptions}
              onChange={(value) => setTarget(value)}
              className="u-w-full"
            />
          </div>

          <div className="season-rename-field">
            <Text className="ui-label">Mode</Text>
            <Select
              value={mode}
              options={modeOptions}
              onChange={(value) => setMode(value)}
              className="u-w-full"
            />
          </div>
        </Flex>

        <Flex gap={10} wrap>
          <div className="season-rename-field large">
            <Text className="ui-label">Find</Text>
            <Input
              value={findText}
              placeholder={mode === "REGEX" ? "Example: ^Episode\\s+(\\d+)" : "Text to find"}
              onChange={(event) => setFindText(event.target.value)}
            />
          </div>

          <div className="season-rename-field large">
            <Text className="ui-label">Replace with</Text>
            <Input
              value={replaceText}
              placeholder={mode === "REGEX" ? "Example: Ep $1" : "Replacement text"}
              onChange={(event) => setReplaceText(event.target.value)}
            />
          </div>
        </Flex>

        <Space size={16} wrap>
          <Checkbox
            checked={caseInsensitive}
            onChange={(event) => setCaseInsensitive(event.target.checked)}
          >
            Case-insensitive matching
          </Checkbox>

          <ButtonLikeLink
            text={
              selectedApplicableRows.length === selectableRows.length
                ? "Unselect all preview matches"
                : "Select all preview matches"
            }
            onClick={() => {
              if (selectedApplicableRows.length === selectableRows.length) {
                setSelectedEpisodeIds(new Set());
                return;
              }

              setSelectedEpisodeIds(new Set(selectableRows));
            }}
          />
        </Space>

        {mode === "REGEX" && (
          <Text type="secondary" className="u-text-12">
            Regex mode supports capture groups in replacement text (for example, $1, $2).
          </Text>
        )}

        {preview.errorMessage && (
          <Alert
            type="error"
            showIcon
            message="Invalid regex pattern"
            description={preview.errorMessage}
          />
        )}

        {!preview.errorMessage && hasFindText && selectableRows.length === 0 && (
          <Alert
            type="info"
            showIcon
            message="No matching episodes"
            description="Update find/replace values to preview changes."
          />
        )}

        <Table
          size="small"
          rowKey="videoId"
          pagination={false}
          dataSource={preview.rows}
          scroll={{ y: 360 }}
          columns={[
            {
              title: "Apply",
              key: "apply",
              width: 80,
              render: (_, row) => {
                const isSelectable = row.isChanged && !row.isInvalidResult;

                return (
                  <Checkbox
                    disabled={!isSelectable}
                    checked={isSelectable && selectedEpisodeIds.has(row.videoId)}
                    onChange={(event) => {
                      const nextSelection = new Set(selectedEpisodeIds);

                      if (event.target.checked) {
                        nextSelection.add(row.videoId);
                      } else {
                        nextSelection.delete(row.videoId);
                      }

                      setSelectedEpisodeIds(nextSelection);
                    }}
                  />
                );
              },
            },
            {
              title: "Episode",
              key: "episode",
              width: 100,
              render: (_, row) => `E${row.episodeNumber.toString().padStart(2, "0")}`,
            },
            {
              title: "Before",
              dataIndex: "before",
              key: "before",
              width: "40%",
              render: (value: string) => value || <Text type="secondary">(empty)</Text>,
            },
            {
              title: "After",
              dataIndex: "after",
              key: "after",
              width: "40%",
              render: (value: string, row) => {
                if (row.isInvalidResult) {
                  return <Text type="danger">Result would be empty (not allowed)</Text>;
                }

                return value || <Text type="secondary">(empty)</Text>;
              },
            },
          ]}
        />

        <Text type="secondary" className="u-text-12">
          {selectedApplicableRows.length} of {selectableRows.length} matching episodes selected.
        </Text>
      </Space>
    </Modal>
  );
};

interface ButtonLikeLinkProps {
  text: string;
  onClick: () => void;
}

const ButtonLikeLink = ({ text, onClick }: ButtonLikeLinkProps) => (
  <button type="button" className="text-button-link" onClick={onClick}>
    {text}
  </button>
);
