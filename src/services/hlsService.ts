import { spawn } from 'child_process';
import { mkdtemp, readFile, rm } from 'fs/promises';
import os from 'os';
import path from 'path';
import { env } from '../config/env';

function run(command: string, args: string[]) {
  return new Promise<string>((resolve, reject) => {
    const process = spawn(command, args, { shell: false, windowsHide: true });
    let output = '';
    let errors = '';
    process.stdout.on('data', (chunk) => (output += chunk.toString()));
    process.stderr.on('data', (chunk) => (errors += chunk.toString()));
    process.on('error', reject);
    process.on('close', (code) => {
      if (code === 0) resolve(output);
      else reject(new Error(`Video processing failed${errors ? `: ${errors.slice(-1200)}` : ''}`));
    });
  });
}

type ProbeStream = {
  codec_type?: string;
  width?: number;
  height?: number;
  duration?: string;
  disposition?: { attached_pic?: number };
};

type ProbeFormat = {
  duration?: string;
  format_name?: string;
};

export function parseProbeOutput(output: string, { requireVideo = true } = {}) {
  const parsed = JSON.parse(output) as { streams?: ProbeStream[]; format?: ProbeFormat };
  const streams = parsed.streams ?? [];
  const stream = streams.find((item) => item.codec_type === 'video' && item.disposition?.attached_pic !== 1)
    ?? streams.find((item) => item.codec_type === 'video');
  if (!stream && requireVideo) {
    throw new Error('This file has no video track');
  }
  const duration = Number(parsed.format?.duration ?? stream?.duration ?? 0);
  return {
    durationSeconds: Math.max(1, Math.round(Number.isFinite(duration) ? duration : 0)),
    orientation: (stream?.height ?? 0) > (stream?.width ?? 0) ? 'vertical' as const : 'horizontal' as const,
    hasAudio: streams.some((item) => item.codec_type === 'audio'),
    hasVideo: Boolean(stream),
  };
}

function hlsArgs(inputPath: string, outputDir: string, videoMap: string, audioPath?: string) {
  const inputs = audioPath
    ? ['-i', inputPath, '-i', audioPath, '-map', videoMap, '-map', '1:a:0']
    : ['-i', inputPath, '-map', videoMap, '-map', '0:a:0?'];
  return [
    '-hide_banner', '-y',
    '-analyzeduration', '100M', '-probesize', '100M',
    '-fflags', '+genpts+discardcorrupt',
    ...inputs,
    '-sn', '-dn',
    '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '23',
    '-profile:v', 'main', '-level', '4.0', '-pix_fmt', 'yuv420p',
    '-vf', 'scale=trunc(iw/2)*2:trunc(ih/2)*2',
    '-c:a', 'aac', '-b:a', '128k', '-ac', '2', '-ar', '48000',
    '-max_muxing_queue_size', '2048',
    '-avoid_negative_ts', 'make_zero',
    '-start_number', '0', '-hls_time', '4', '-hls_playlist_type', 'vod', '-hls_flags', 'independent_segments',
    '-hls_segment_filename', path.join(outputDir, 'segment%03d.ts'),
    path.join(outputDir, 'playlist.m3u8'),
  ];
}

export async function segmentToHls(inputPath: string, audioPath?: string) {
  const outputDir = await mkdtemp(path.join(os.tmpdir(), 'kido-hls-'));
  try {
    try {
      await run(env.ffmpegPath, hlsArgs(inputPath, outputDir, '0:V:0', audioPath));
    } catch {
      await run(env.ffmpegPath, hlsArgs(inputPath, outputDir, '0:v:0', audioPath));
    }
    await readFile(path.join(outputDir, 'playlist.m3u8'), 'utf8');
    return outputDir;
  } catch (error) {
    await rm(outputDir, { recursive: true, force: true });
    throw error;
  }
}

export async function extractThumbnail(inputPath: string, outputPath: string) {
  try {
    await run(env.ffmpegPath, [
      '-hide_banner', '-y', '-ss', '0.25', '-i', inputPath,
      '-frames:v', '1', '-vf', "scale='min(640,iw)':-2", '-q:v', '3',
      outputPath,
    ]);
  } catch {
    await run(env.ffmpegPath, [
      '-hide_banner', '-y', '-i', inputPath,
      '-frames:v', '1', '-vf', "scale='min(640,iw)':-2", '-q:v', '3',
      outputPath,
    ]);
  }
  await readFile(outputPath);
}

export async function probeVideo(inputPath: string) {
  const output = await run(env.ffprobePath, [
    '-v', 'error',
    '-show_streams',
    '-show_format',
    '-of', 'json',
    inputPath,
  ]);
  return parseProbeOutput(output, { requireVideo: false });
}
