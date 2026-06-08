interface ReviewFileTreeTabProps {
  fileTreeLines: string[];
}

export const ReviewFileTreeTab = ({ fileTreeLines }: ReviewFileTreeTabProps) => (
  <div className="review-tab-panel">
    <pre className="file-tree-preview">{fileTreeLines.join("\n")}</pre>
  </div>
);
