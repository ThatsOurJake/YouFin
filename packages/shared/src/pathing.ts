import type { ProjectSubmission, VideoSubmission } from "./schemas";

const INVALID_FILE_CHARS = new Set([
  "<",
  ">",
  ":",
  '"',
  "/",
  "\\",
  "|",
  "?",
  "*",
]);
const MULTIPLE_SPACES = /\s{2,}/g;
const TRAILING_DOTS_OR_SPACES = /[.\s]+$/g;

const pad2 = (value: number) => value.toString().padStart(2, "0");

const isAsciiControlChar = (char: string) => char.charCodeAt(0) <= 0x1f;

export const sanitizeFileSegment = (value: string) =>
  Array.from(value)
    .map((char) =>
      INVALID_FILE_CHARS.has(char) || isAsciiControlChar(char) ? " " : char,
    )
    .join("")
    .replace(MULTIPLE_SPACES, " ")
    .replace(TRAILING_DOTS_OR_SPACES, "")
    .trim();

const withYear = (title: string, year?: number) => {
  const safeTitle = sanitizeFileSegment(title);
  return year ? `${safeTitle} (${year})` : safeTitle;
};

export const buildEpisodeCode = (seasonNumber: number, episodeNumber: number) =>
  `S${pad2(seasonNumber)}E${pad2(episodeNumber)}`;

export const joinPosixPath = (...segments: string[]) =>
  segments.filter((segment) => segment.length > 0).join("/");

export interface VideoArtifactPlan {
  folderRelativePath: string;
  outputTemplateRelativePath: string;
  mediaPreviewRelativePath: string;
  nfoRelativePath: string;
  thumbnailRelativePath?: string;
}

export const buildVideoArtifactPlan = (
  project: Pick<ProjectSubmission, "includeThumbnails" | "seriesDetails">,
  video: VideoSubmission,
): VideoArtifactPlan => {
  if (video.videoKind === "MOVIE") {
    const movieFolderName = withYear(
      video.movieDetails.title,
      video.movieDetails.year,
    );
    const movieBaseName = withYear(
      video.movieDetails.title,
      video.movieDetails.year,
    );
    const folderRelativePath = movieFolderName;
    const outputTemplateRelativePath = joinPosixPath(
      folderRelativePath,
      `${movieBaseName}.%(ext)s`,
    );
    const mediaPreviewRelativePath = joinPosixPath(
      folderRelativePath,
      `${movieBaseName}.mp4`,
    );
    const nfoRelativePath = joinPosixPath(
      folderRelativePath,
      `${movieBaseName}.nfo`,
    );

    return {
      folderRelativePath,
      outputTemplateRelativePath,
      mediaPreviewRelativePath,
      nfoRelativePath,
      ...(project.includeThumbnails
        ? {
          thumbnailRelativePath: joinPosixPath(
            folderRelativePath,
            "cover.jpg",
          ),
        }
        : {}),
    };
  }

  const seriesTitle = sanitizeFileSegment(video.episodeDetails.seriesTitle);
  const seasonNumber = video.episodeDetails.seasonNumber;
  const episodeNumber = video.episodeDetails.episodeNumber;
  const seriesFolderName = withYear(seriesTitle, project.seriesDetails?.year);
  const seasonFolderName =
    project.seriesDetails?.seasonFolderNames?.[seasonNumber.toString()] ||
    `Season ${pad2(seasonNumber)}`;
  const episodeCode = buildEpisodeCode(seasonNumber, episodeNumber);
  const episodeBaseName = `${seriesTitle} ${episodeCode}`;
  const folderRelativePath = joinPosixPath(seriesFolderName, seasonFolderName);
  const outputTemplateRelativePath = joinPosixPath(
    folderRelativePath,
    `${episodeBaseName}.%(ext)s`,
  );
  const mediaPreviewRelativePath = joinPosixPath(
    folderRelativePath,
    `${episodeBaseName}.mp4`,
  );
  const nfoRelativePath = joinPosixPath(
    folderRelativePath,
    `${episodeBaseName}.nfo`,
  );

  return {
    folderRelativePath,
    outputTemplateRelativePath,
    mediaPreviewRelativePath,
    nfoRelativePath,
    ...(project.includeThumbnails
      ? {
        thumbnailRelativePath: joinPosixPath(
          folderRelativePath,
          `${episodeBaseName}-thumb.jpg`,
        ),
      }
      : {}),
  };
};

export const buildSeriesRootFolder = (
  seriesTitle: string,
  seriesYear?: number,
) => withYear(seriesTitle, seriesYear);

export const buildSeriesNfoRelativePath = (
  seriesTitle: string,
  seriesYear?: number,
) =>
  joinPosixPath(buildSeriesRootFolder(seriesTitle, seriesYear), "tvshow.nfo");

export const buildSeasonNfoRelativePath = (
  seriesTitle: string,
  seasonNumber: number,
  seriesYear?: number,
  seasonFolderName?: string,
) =>
  joinPosixPath(
    buildSeriesRootFolder(seriesTitle, seriesYear),
    seasonFolderName || `Season ${pad2(seasonNumber)}`,
    "season.nfo",
  );
