import path from 'node:path';
import multer from 'multer';
import { ApiError } from '../utils/ApiError';

const ALLOWED_EXTENSIONS = new Set([
  '.txt',
  '.md',
  '.json',
  '.pdf',
  '.png',
  '.jpg',
  '.jpeg',
  '.zip',
]);

const ALLOWED_MIME_TYPES = new Set([
  'text/plain',
  'text/markdown',
  'application/json',
  'application/pdf',
  'image/png',
  'image/jpeg',
  'application/zip',
  'application/x-zip-compressed',
]);

export function sanitizeFilename(originalName: string): string {
  const base = path.basename(originalName).replace(/[^a-zA-Z0-9._-]/g, '_');
  return base.slice(0, 120) || 'evidence.bin';
}

export const uploadEvidenceMiddleware = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 5 * 1024 * 1024, // 5 MB per file
    files: 3,
  },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (!ALLOWED_EXTENSIONS.has(ext) || !ALLOWED_MIME_TYPES.has(file.mimetype)) {
      cb(
        new ApiError(
          400,
          `Unsupported file type (${ext || file.mimetype}). Allowed: txt, md, json, pdf, png, jpg, zip.`,
        ),
      );
      return;
    }
    cb(null, true);
  },
});
