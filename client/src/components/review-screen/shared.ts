import type { ProjectSubmission } from "@yt/shared";

export type EpisodeVideo = Extract<
  ProjectSubmission["videos"][number],
  { videoKind: "EPISODE" }
>;

export const formatBytesEstimate = (seconds: number) => {
  const estimatedMb = Math.round((seconds / 60) * 20);
  if (estimatedMb < 1000) {
    return `${estimatedMb} MB`;
  }

  return `${(estimatedMb / 1024).toFixed(1)} GB`;
};

export const xmlAsHighlightedHtml = (content: string) =>
  content
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replace(/(&lt;\/?)([^&\s]+)(.*?&gt;)/g, (_match, start, tagName, end) => {
      return `${start}<span class="xml-tag">${tagName}</span>${end}`;
    });

export const basename = (relativePath: string) =>
  relativePath.split("/").at(-1) ?? relativePath;

type FileTreeNode = Map<string, FileTreeNode>;

export const buildTreeLines = (paths: string[]) => {
  const root: FileTreeNode = new Map();

  for (const filePath of paths) {
    const segments = filePath
      .split("/")
      .filter((segment) => segment.length > 0);
    let cursor = root;

    for (const segment of segments) {
      if (!cursor.has(segment)) {
        cursor.set(segment, new Map());
      }

      cursor = cursor.get(segment) as FileTreeNode;
    }
  }

  const walk = (node: FileTreeNode, prefix: string) => {
    const lines: string[] = [];
    const entries = [...node.entries()];

    for (const [index, [name, child]] of entries.entries()) {
      const isLast = index === entries.length - 1;
      const connector = isLast ? "└─ " : "├─ ";
      const childPrefix = `${prefix}${isLast ? "   " : "│  "}`;

      lines.push(`${prefix}${connector}${name}`);
      if (child.size > 0) {
        lines.push(...walk(child, childPrefix));
      }
    }

    return lines;
  };

  return walk(root, "");
};
