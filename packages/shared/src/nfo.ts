import type { ProjectSubmission, VideoSubmission } from "./schemas";

const escapeXml = (value: string) =>
  value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");

const optionalTag = (tagName: string, value?: string | number) => {
  if (value === undefined || value === null || `${value}`.trim().length === 0) {
    return "";
  }

  return `  <${tagName}>${escapeXml(`${value}`)}</${tagName}>`;
};

export const buildMovieNfo = (
  video: Extract<VideoSubmission, { videoKind: "MOVIE" }>,
) => {
  const lines = [
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
    "<movie>",
    `  <title>${escapeXml(video.movieDetails.title.trim())}</title>`,
    optionalTag("originaltitle", video.originalTitle.trim()),
    optionalTag("plot", video.description?.trim()),
    optionalTag("year", video.movieDetails.year ?? video.releaseYear),
    optionalTag("studio", video.uploader),
    "</movie>",
  ];

  return lines.filter((line) => line.length > 0).join("\n");
};

export const buildEpisodeNfo = (
  video: Extract<VideoSubmission, { videoKind: "EPISODE" }>,
) => {
  const lines = [
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
    "<episodedetails>",
    `  <title>${escapeXml(video.episodeDetails.episodeTitle.trim())}</title>`,
    `  <showtitle>${escapeXml(video.episodeDetails.seriesTitle.trim())}</showtitle>`,
    optionalTag("season", video.episodeDetails.seasonNumber),
    optionalTag("episode", video.episodeDetails.episodeNumber),
    optionalTag("displayseason", video.episodeDetails.displaySeasonNumber),
    optionalTag("displayepisode", video.episodeDetails.displayEpisodeNumber),
    optionalTag("plot", video.description?.trim()),
    optionalTag("studio", video.uploader),
    optionalTag("aired", video.uploadedAt),
    "</episodedetails>",
  ];

  return lines.filter((line) => line.length > 0).join("\n");
};

export const buildTvShowNfo = (
  project: Pick<ProjectSubmission, "seriesDetails">,
) => {
  if (!project.seriesDetails) {
    return undefined;
  }

  const lines = [
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
    "<tvshow>",
    `  <title>${escapeXml(project.seriesDetails.title.trim())}</title>`,
    optionalTag("plot", project.seriesDetails.description?.trim()),
    optionalTag("year", project.seriesDetails.year),
    "</tvshow>",
  ];

  return lines.filter((line) => line.length > 0).join("\n");
};

export const buildSeasonNfo = (
  seasonNumber: number,
  seasonName?: string,
  seasonDescription?: string,
) => {
  const lines = [
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
    "<season>",
    `  <seasonnumber>${seasonNumber}</seasonnumber>`,
    optionalTag("title", seasonName),
    optionalTag("plot", seasonDescription),
    "</season>",
  ];

  return lines.filter((line) => line.length > 0).join("\n");
};

export const buildVideoNfo = (video: VideoSubmission) => {
  if (video.videoKind === "MOVIE") {
    return buildMovieNfo(video);
  }

  return buildEpisodeNfo(video);
};
