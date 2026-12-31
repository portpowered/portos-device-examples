import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';

/** Reads what the device remembered from its last run, or an empty object on the first run. */
export async function load(file) {
  try {
    return JSON.parse(await readFile(file, 'utf8'));
  } catch (error) {
    if (error.code === 'ENOENT') return {};
    throw error;
  }
}

/** Saves it again. The file holds the device's key and refresh token, so only your user may read it. */
export async function save(file, saved) {
  await mkdir(path.dirname(file), { recursive: true, mode: 0o700 });
  const next = `${file}.next`;
  await writeFile(next, JSON.stringify(saved, null, 2), { mode: 0o600 });
  await rename(next, file); // a crash never leaves a half-written file
}
