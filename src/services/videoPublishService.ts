import { randomUUID } from 'crypto';
import path from 'path';
import { rm } from 'fs/promises';
import { Video, VideoCategory, LanguageCode } from '../models/types';
import { videoRepository } from '../repositories/videoRepository';
import { extractThumbnail, probeVideo, segmentToHls } from './hlsService';
import { deleteVideoObjects, publicObjectUrl, uploadHlsDirectory } from './minioService';

export type VideoPublishMetadata = {
  title: string;
  description: string;
  category: VideoCategory;
  language: LanguageCode;
  minAge: number;
  maxAge: number;
  isShort: boolean;
  isEducational: boolean;
  isReligious: boolean;
  orientation?: 'vertical' | 'horizontal';
  creator: string;
  tags: string[];
  thumbnailUrl?: string;
};

export async function publishVideoFromPath(filePath: string, metadata: VideoPublishMetadata, audioPath?: string) {
  let outputDir: string | undefined;
  const id = `video_${randomUUID()}`;
  try {
    const probe = await probeVideo(filePath);
    if (!probe.hasVideo) throw new Error('This file has no video track');
    outputDir = await segmentToHls(filePath, audioPath);
    let thumbnailUrl = metadata.thumbnailUrl?.trim() || '';
    if (!thumbnailUrl) {
      try {
        await extractThumbnail(filePath, path.join(outputDir, 'thumb.jpg'));
        thumbnailUrl = publicObjectUrl(id, 'thumb.jpg');
      } catch {}
    }
    const playlistUrl = await uploadHlsDirectory(id, outputDir);
    const video: Video = {
      id,
      title: metadata.title,
      description: metadata.description,
      videoUrl: playlistUrl,
      thumbnailUrl,
      category: metadata.category,
      language: metadata.language,
      minAge: metadata.minAge,
      maxAge: metadata.maxAge,
      durationSeconds: probe.durationSeconds,
      orientation: metadata.orientation ?? probe.orientation,
      isShort: metadata.isShort,
      isEducational: metadata.isEducational,
      isReligious: metadata.isReligious,
      creator: metadata.creator,
      tags: metadata.tags,
      createdAt: new Date().toISOString(),
    };
    await videoRepository.save(video);
    return video;
  } catch (error) {
    try { await deleteVideoObjects(id); } catch {}
    throw error;
  } finally {
    if (outputDir) await rm(outputDir, { recursive: true, force: true });
  }
}

export async function publishRelatedMedia(paths: string[], metadata: VideoPublishMetadata) {
  if (paths.length === 1) return publishVideoFromPath(paths[0], metadata);
  const inspections = await Promise.all(paths.map(async (filePath) => ({
    filePath,
    probe: await probeVideo(filePath),
  })));
  const video = inspections.find((item) => item.probe.hasVideo);
  if (!video) throw new Error('This file has no video track');
  const audio = video.probe.hasAudio
    ? undefined
    : inspections.find((item) => item.probe.hasAudio && item.filePath !== video.filePath);
  return publishVideoFromPath(video.filePath, metadata, audio?.filePath);
}
