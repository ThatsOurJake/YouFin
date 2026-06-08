import type { ProjectSubmission } from "@yt/shared";
import { MovieMetadataEditor } from "./metadata-editor/MovieMetadataEditor";
import { SeriesMetadataEditor } from "./metadata-editor/SeriesMetadataEditor";

interface MetadataEditorProps {
  draft: ProjectSubmission;
  unsortedVideoIds: Set<string>;
  onUnsortedVideoIdsChange: (next: Set<string>) => void;
  onChange: (nextDraft: ProjectSubmission) => void;
}

export const MetadataEditor = ({
  draft,
  unsortedVideoIds,
  onUnsortedVideoIdsChange,
  onChange,
}: MetadataEditorProps) => {
  if (draft.treatmentMode === "MOVIE") {
    return (
      <MovieMetadataEditor
        draft={draft}
        unsortedVideoIds={unsortedVideoIds}
        onUnsortedVideoIdsChange={onUnsortedVideoIdsChange}
        onChange={onChange}
      />
    );
  }

  return (
    <SeriesMetadataEditor
      draft={draft}
      unsortedVideoIds={unsortedVideoIds}
      onUnsortedVideoIdsChange={onUnsortedVideoIdsChange}
      onChange={onChange}
    />
  );
};
