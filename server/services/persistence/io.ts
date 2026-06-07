import fs from "node:fs/promises";
import { decode, encode } from "@msgpack/msgpack";

export const MESSAGEPACK_FILE_EXTENSION = ".mpk";

export const ensureDirectory = async (directoryPath: string) => {
  await fs.mkdir(directoryPath, { recursive: true });
};

export const writeMessagePackFile = async (filePath: string, value: unknown) => {
  const encoded = encode(value);
  await fs.writeFile(filePath, encoded);
};

export const readMessagePackFile = async (filePath: string): Promise<unknown> => {
  const fileBuffer = await fs.readFile(filePath);
  return decode(fileBuffer) as unknown;
};

export const readDirectorySafely = async (directoryPath: string) => {
  try {
    return await fs.readdir(directoryPath);
  } catch {
    return [] as string[];
  }
};
