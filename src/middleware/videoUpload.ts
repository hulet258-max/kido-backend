import { mkdirSync } from 'fs';
import os from 'os';
import path from 'path';
import multer from 'multer';
import { env } from '../config/env';
import { isAcceptedVideoUpload } from '../utils/videoImport';

const uploadDir = path.join(os.tmpdir(), 'kido-uploads');
mkdirSync(uploadDir, { recursive: true });

export const videoUpload = multer({
  dest: uploadDir,
  limits: { fileSize: env.maxUploadMb * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, callback) => {
    if (!isAcceptedVideoUpload(file)) {
      callback(new Error('Upload a video file'));
      return;
    }
    callback(null, true);
  },
});
