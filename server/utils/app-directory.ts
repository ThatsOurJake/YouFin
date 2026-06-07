import path from "node:path";
import appdataPath from "appdata-path";

const APP_NAME_PROD = "youfin";
const APP_NAME_DEV = "youfin-dev";

export const getAppDirectory = () => {
  const baseAppDataDirectory = appdataPath();
  const appName = process.env.NODE_ENV === "production" ? APP_NAME_PROD : APP_NAME_DEV;

  return path.join(baseAppDataDirectory, appName);
};
