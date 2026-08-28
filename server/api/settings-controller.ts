import {
  cookiesSettingsStatusSchema,
  saveCookiesSettingsRequestSchema,
} from "@yt/shared";
import type { Context } from "koa";
import {
  CookiesFormatError,
  clearCookies,
  getConfiguredCookiesPath,
  saveCookiesText,
} from "../services/cookies";
import { loggerBuilder } from "../utils/logger";

const logger = loggerBuilder({ location: "SettingsController" });

const getCookiesStatus = async () =>
  cookiesSettingsStatusSchema.parse({
    configured: Boolean(await getConfiguredCookiesPath()),
  });

export const getCookiesSettingsController = async (ctx: Context) => {
  ctx.status = 200;
  ctx.body = await getCookiesStatus();
};

export const saveCookiesSettingsController = async (ctx: Context) => {
  const parsedBody = saveCookiesSettingsRequestSchema.safeParse(ctx.request.body);

  if (!parsedBody.success) {
    ctx.status = 400;
    ctx.body = { error: "Invalid cookie settings", details: parsedBody.error.flatten() };
    return;
  }

  try {
    await saveCookiesText(parsedBody.data.cookiesText);
    ctx.status = 200;
    ctx.body = await getCookiesStatus();
  } catch (error) {
    if (error instanceof CookiesFormatError) {
      ctx.status = 400;
      ctx.body = { error: error.message };
      return;
    }

    logger.error({
      message: error instanceof Error ? error.message : "Failed to save cookies",
      stack: error instanceof Error ? error.stack : undefined,
    });
    ctx.status = 500;
    ctx.body = { error: "Failed to save cookies" };
  }
};

export const clearCookiesSettingsController = async (ctx: Context) => {
  await clearCookies();
  ctx.status = 200;
  ctx.body = await getCookiesStatus();
};
