import type { ProjectSubmission, TreatmentMode } from "@yt/shared";
import { Button, Checkbox, Input, InputNumber, Select, Typography } from "antd";
import { getSeasonLabel } from "../../utils/draft-builder";
import { treatmentOptions } from "./shared";

const { Text } = Typography;

interface SeasonSidebarProps {
  activeSeasonKey: string;
  draft: ProjectSubmission;
  seasonCountByNumber: Map<number, number>;
  seasonNumbers: number[];
  unsortedVideoCount: number;
  onActiveSeasonChange: (seasonKey: string) => void;
  onAddSeason: () => void;
  onIncludeThumbnailsChange: (includeThumbnails: boolean) => void;
  onSeriesTitleChange: (title: string) => void;
  onSeriesYearChange: (year: number | undefined) => void;
  onTreatmentModeChange: (treatmentMode: TreatmentMode) => void;
}

export const SeasonSidebar = ({
  activeSeasonKey,
  draft,
  seasonCountByNumber,
  seasonNumbers,
  unsortedVideoCount,
  onActiveSeasonChange,
  onAddSeason,
  onIncludeThumbnailsChange,
  onSeriesTitleChange,
  onSeriesYearChange,
  onTreatmentModeChange,
}: SeasonSidebarProps) => (
  <section className="season-column">
    <div className="season-column-top">
      <Text className="ui-label">Series title</Text>
      <Input
        value={draft.seriesDetails?.title}
        onChange={(event) => onSeriesTitleChange(event.target.value)}
      />

      <Text className="ui-label u-mt-md">Series year</Text>
      <InputNumber
        min={1900}
        max={3000}
        className="u-w-full"
        value={draft.seriesDetails?.year}
        onChange={(value) => onSeriesYearChange(value ?? undefined)}
      />

      <div className="u-mt-md">
        <Checkbox
          checked={draft.includeThumbnails}
          onChange={(event) => onIncludeThumbnailsChange(event.target.checked)}
        >
          Download thumbnails
        </Checkbox>
      </div>

      <Text className="ui-label u-mt-md">Treatment mode</Text>
      <Select
        value={draft.treatmentMode}
        options={treatmentOptions(draft.sourceKind)}
        onChange={onTreatmentModeChange}
        className="u-w-full"
      />
    </div>

    <div className="season-list-wrap">
      <button
        type="button"
        className={activeSeasonKey === "UNSORTED" ? "season-row active" : "season-row"}
        onClick={() => onActiveSeasonChange("UNSORTED")}
      >
        <span className="dot warning" />
        <span>Unsorted</span>
        <span className="count">{unsortedVideoCount}</span>
      </button>

      {seasonNumbers.map((seasonNumber) => {
        const label =
          draft.seriesDetails?.seasonNames?.[seasonNumber.toString()] ??
          getSeasonLabel(seasonNumber);

        return (
          <button
            type="button"
            key={seasonNumber}
            className={
              activeSeasonKey === seasonNumber.toString() ? "season-row active" : "season-row"
            }
            onClick={() => onActiveSeasonChange(seasonNumber.toString())}
          >
            <span className="dot accent" />
            <span>{label}</span>
            <span className="count">{seasonCountByNumber.get(seasonNumber) ?? 0}</span>
          </button>
        );
      })}
    </div>

    <Button type="dashed" block onClick={onAddSeason}>
      Add new season
    </Button>
  </section>
);
