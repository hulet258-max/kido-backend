import { readdir, stat } from 'fs/promises';
import path from 'path';

const videoExtensions = new Set([
  '.3g2', '.3gp', '.asf', '.avi', '.divx', '.f4v', '.flv', '.hevc', '.m2t', '.m2ts',
  '.m4v', '.mkv', '.mov', '.mp4', '.mpe', '.mpeg', '.mpg', '.mts', '.mxf', '.ogv',
  '.qt', '.rm', '.rmvb', '.ts', '.vob', '.webm', '.wmv', '.wtv', '.xvid',
]);

const ambiguousContainers = new Set([
  'application/octet-stream',
  'binary/octet-stream',
  'application/ogg',
  'application/x-matroska',
  'application/mxf',
  'audio/ogg',
  'audio/webm',
]);

export function isVideoFileName(name: string) {
  return videoExtensions.has(path.extname(name).toLowerCase());
}

export function isAcceptedVideoUpload(file: { mimetype?: string; originalname?: string }) {
  const mime = (file.mimetype || '').toLowerCase().trim();
  if (mime.startsWith('video/')) return true;
  if (isVideoFileName(file.originalname || '')) return true;
  return !mime || ambiguousContainers.has(mime);
}

export function incrementedTitle(base: string, index: number) {
  const suffix = ` ${index}`;
  return `${base.slice(0, Math.max(1, 160 - suffix.length))}${suffix}`;
}

export function mediaGroupKey(filePath: string) {
  return path.basename(filePath).replace(/\.[^.]+$/, '').replace(/\.f\d+$/i, '');
}

export function groupRelatedMediaFiles(files: string[]) {
  const groups = new Map<string, string[]>();
  for (const file of files) {
    const key = mediaGroupKey(file);
    const list = groups.get(key) ?? [];
    list.push(file);
    groups.set(key, list);
  }
  return [...groups.values()].map((group) =>
    [...group].sort((left, right) => path.basename(left).localeCompare(path.basename(right), undefined, { numeric: true, sensitivity: 'base' })),
  );
}

export async function listVideoFilesInFolder(folder: string) {
  const resolved = path.resolve(folder);
  const info = await stat(resolved);
  if (!info.isDirectory()) {
    throw new Error('The given path is not a folder');
  }
  const entries = await readdir(resolved, { withFileTypes: true });
  return entries
    .filter((entry) => entry.isFile() && isVideoFileName(entry.name))
    .map((entry) => path.join(resolved, entry.name))
    .sort((left, right) => path.basename(left).localeCompare(path.basename(right), undefined, { numeric: true, sensitivity: 'base' }));
}
