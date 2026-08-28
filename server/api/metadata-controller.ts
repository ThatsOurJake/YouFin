import { metadataRequestSchema, metadataResponseSchema } from "@yt/shared";
import type { Context } from "koa";
import { getCachedThumbnail } from "../services/thumbnail-cache";
import { getConfiguredCookiesPath } from "../services/cookies";
import {
  CookiesRequiredError,
  fetchMetadataFromYtDlp,
} from "../services/ytdlp-service";
import { loggerBuilder } from "../utils/logger";

const logger = loggerBuilder({
  location: "MetadataController",
});

export const metadataController = async (ctx: Context) => {
  const parsedBody = metadataRequestSchema.safeParse(ctx.request.body);

  if (!parsedBody.success) {
    const details = parsedBody.error.flatten();

    logger.error({
      message: `Invalid URL payload\n${details}`,
    });

    ctx.status = 400;
    ctx.body = {
      error: "Invalid URL payload",
      details,
    };
    return;
  }

  try {
    const cookiesFilePath = await getConfiguredCookiesPath();
    const metadata = await fetchMetadataFromYtDlp(
      parsedBody.data.url,
      cookiesFilePath ? { cookiesFilePath } : undefined,
    );
    ctx.status = 200;
    ctx.body = metadataResponseSchema.parse(metadata);
  } catch (error) {
    const errMsg =
      error instanceof Error ? error.message : "Unknown metadata error";
    const errStack = error instanceof Error ? error.stack : "";

    logger.error({
      message: errMsg,
      stack: errStack,
    });

    ctx.status = 500;
    ctx.body = {
      error: "Failed to fetch metadata",
      details: errMsg,
      ...(error instanceof CookiesRequiredError
        ? { code: "COOKIES_REQUIRED" }
        : {}),
    };
  }
};

export const thumbnailProxyController = async (ctx: Context) => {
  const urlFromQuery =
    typeof ctx.query.url === "string" ? ctx.query.url : undefined;

  if (!urlFromQuery) {
    ctx.status = 400;
    ctx.body = {
      error: "Invalid thumbnail URL",
      details: "url query parameter is required",
    };
    return;
  }

  try {
    new URL(urlFromQuery);
  } catch {
    ctx.status = 400;
    ctx.body = {
      error: "Invalid thumbnail URL",
      details: "url query parameter must be a valid URL",
    };
    return;
  }

  try {
    const thumbnail = await getCachedThumbnail(urlFromQuery);
    ctx.status = 200;
    ctx.set("Cache-Control", "public, max-age=3600");
    ctx.type = thumbnail.contentType;
    ctx.body = thumbnail.buffer;
  } catch (error) {
    ctx.status = 500;
    ctx.body = {
      error: "Failed to proxy thumbnail",
      details: error instanceof Error ? error.message : "Unknown thumbnail error",
    };
  }
};
