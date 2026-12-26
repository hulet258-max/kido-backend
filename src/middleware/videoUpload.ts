import { mkdirSync } from 'fs';
import os from 'os';
import path from 'path';
import multer from 'multer';
import { env } from '../config/env';
import { isAcceptedVideoUpload } from '../utils/videoImport';

const uploadDir = path.join(os.tmpdir(), 'kido-uploads');
mkdirSync(uploadDir, { recursive: true });

function isAudioSidecar(file: { mimetype?: string; originalname?: string }) {
  const mime = (file.mimetype || '').toLowerCase().trim();
  const name = (file.originalname || '').toLowerCase();
  if (mime.startsWith('audio/') || mime.startsWith('video/')) return true;
  return /\.(webm|m4a|mp3|aac|ogg|opus|wav|mp4)$/.test(name);
}

export const videoUpload = multer({
  dest: uploadDir,
  limits: { fileSize: env.maxUploadMb * 1024 * 1024, files: 2 },
  fileFilter: (_req, file, callback) => {
    const accepted = file.fieldname === 'audio' ? isAudioSidecar(file) : isAcceptedVideoUpload(file);
    if (!accepted) {
      callback(new Error(file.fieldname === 'audio' ? 'Upload an audio file' : 'Upload a video file'));
      return;
    }
    callback(null, true);
  },
});
