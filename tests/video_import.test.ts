import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtemp, writeFile, rm } from 'fs/promises';
import os from 'os';
import path from 'path';
import { env } from '../src/config/env';
import { publicObjectUrl } from '../src/services/minioService';
import { groupRelatedMediaFiles, incrementedTitle, isAcceptedVideoUpload, isVideoFileName, listVideoFilesInFolder } from '../src/utils/videoImport';

test('incremented titles append a 1-based index and stay within 160 characters', () => {
  assert.equal(incrementedTitle('Space Adventure', 1), 'Space Adventure 1');
  assert.equal(incrementedTitle('Space Adventure', 12), 'Space Adventure 12');
  assert.ok(incrementedTitle('A'.repeat(160), 99).length <= 160);
  assert.match(incrementedTitle('A'.repeat(160), 99), / 99$/);
});

test('common video containers are treated as importable files', () => {
  assert.equal(isVideoFileName('clip.mp4'), true);
  assert.equal(isVideoFileName('clip.MOV'), true);
  assert.equal(isVideoFileName('clip.m4v'), true);
  assert.equal(isVideoFileName('clip.webm'), true);
  assert.equal(isVideoFileName('clip.mkv'), true);
  assert.equal(isVideoFileName('clip.avi'), true);
  assert.equal(isVideoFileName('notes.txt'), false);
  assert.equal(isVideoFileName('thumb.jpg'), false);
});

test('uploads accept any video mime type, extension, or unlabeled binary file', () => {
  assert.equal(isAcceptedVideoUpload({ mimetype: 'video/webm', originalname: 'clip.webm' }), true);
  assert.equal(isAcceptedVideoUpload({ mimetype: 'video/x-matroska', originalname: 'clip.mkv' }), true);
  assert.equal(isAcceptedVideoUpload({ mimetype: 'application/octet-stream', originalname: 'clip.avi' }), true);
  assert.equal(isAcceptedVideoUpload({ mimetype: '', originalname: 'lesson.mp4' }), true);
  assert.equal(isAcceptedVideoUpload({ mimetype: 'image/jpeg', originalname: 'photo.jpg' }), false);
  assert.equal(isAcceptedVideoUpload({ mimetype: 'text/plain', originalname: 'notes.txt' }), false);
});

test('folder import lists video files in numeric name order and skips other files', async () => {
  const folder = await mkdtemp(path.join(os.tmpdir(), 'kido-import-'));
  try {
    await writeFile(path.join(folder, 'notes.txt'), 'skip');
    await writeFile(path.join(folder, 'video_10.mp4'), 'x');
    await writeFile(path.join(folder, 'video_2.MP4'), 'x');
    await writeFile(path.join(folder, 'intro.mov'), 'x');
    await writeFile(path.join(folder, 'clip.webm'), 'x');
    const files = await listVideoFilesInFolder(folder);
    assert.deepEqual(files.map((file) => path.basename(file)), ['clip.webm', 'intro.mov', 'video_2.MP4', 'video_10.mp4']);
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
});

test('yt-dlp split audio and video files are grouped as one title', () => {
  const groups = groupRelatedMediaFiles([
    'C:\\videos\\Cute faces [ZuzakFJUzlA].f616.mp4',
    'C:\\videos\\Cute faces [ZuzakFJUzlA].f251.webm',
    'C:\\videos\\Dire dawa [ZGcUWDGDL98].f699.mp4',
    'C:\\videos\\Dire dawa [ZGcUWDGDL98].f251.webm',
  ]);
  assert.equal(groups.length, 2);
  assert.equal(groups[0].length, 2);
  assert.equal(groups[1].length, 2);
});

test('stored thumbnails use the public MinIO object URL', () => {
  const url = publicObjectUrl('video_abc', 'thumb.jpg');
  assert.equal(url, `${env.minioPublicUrl.replace(/\/$/, '')}/${env.minioBucket}/video_abc/thumb.jpg`);
});
