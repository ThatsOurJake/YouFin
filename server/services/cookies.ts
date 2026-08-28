import fs from "node:fs/promises";
import path from "node:path";
import { COOKIES_FILE_PATH } from "../config";

export class CookiesFormatError extends Error {
  public constructor(message: string) {
    super(message);
    this.name = "CookiesFormatError";
  }
}

const normalizeCookiesText = (cookiesText: string) =>
  cookiesText.replace(/\r\n?/g, "\n").trim();

const parseCookiesText = (cookiesText: string) => {
  const normalizedCookiesText = normalizeCookiesText(cookiesText);

  if (!normalizedCookiesText) {
    throw new CookiesFormatError("Paste Netscape-format cookie data to continue");
  }

  let recordCount = 0;

  for (const [index, sourceLine] of normalizedCookiesText.split("\n").entries()) {
    const line = sourceLine.trim();

    if (!line || (line.startsWith("#") && !line.startsWith("#HttpOnly_"))) {
      continue;
    }

    const fields = line.split("\t");
    if (fields.length !== 7) {
      throw new CookiesFormatError(
        `Cookie record ${index + 1} must contain seven tab-separated fields`,
      );
    }

    const domain = fields[0];
    const includeSubdomains = fields[1];
    const cookiePath = fields[2];
    const secure = fields[3];
    const expiresAtText = fields[4];
    const name = fields[5];
    const expiresAt = Number(expiresAtText);

    if (
      !domain ||
      !includeSubdomains ||
      !cookiePath ||
      !secure ||
      !expiresAtText ||
      !name ||
      (includeSubdomains !== "TRUE" && includeSubdomains !== "FALSE") ||
      !cookiePath.startsWith("/") ||
      (secure !== "TRUE" && secure !== "FALSE") ||
      !Number.isInteger(expiresAt) ||
      expiresAt < 0 ||
      !name
    ) {
      throw new CookiesFormatError(`Cookie record ${index + 1} is invalid`);
    }

    recordCount += 1;
  }

  if (recordCount === 0) {
    throw new CookiesFormatError("No Netscape cookie records were found");
  }
};

export const assertValidCookiesText = (cookiesText: string) => {
  parseCookiesText(cookiesText);
};

export const getConfiguredCookiesPath = async () => {
  try {
    const details = await fs.stat(COOKIES_FILE_PATH);
    return details.isFile() && details.size > 0 ? COOKIES_FILE_PATH : undefined;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      return undefined;
    }

    throw error;
  }
};

export const saveCookiesText = async (cookiesText: string) => {
  assertValidCookiesText(cookiesText);
  await fs.mkdir(path.dirname(COOKIES_FILE_PATH), { recursive: true });

  const temporaryPath = `${COOKIES_FILE_PATH}.${process.pid}.tmp`;
  await fs.writeFile(temporaryPath, `${normalizeCookiesText(cookiesText)}\n`, {
    encoding: "utf8",
    mode: 0o600,
  });
  await fs.chmod(temporaryPath, 0o600);
  await fs.rename(temporaryPath, COOKIES_FILE_PATH);
};

export const clearCookies = async () => {
  try {
    await fs.unlink(COOKIES_FILE_PATH);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
      throw error;
    }
  }
};
