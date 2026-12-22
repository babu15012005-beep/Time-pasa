import {
  deleteObject,
  getDownloadURL,
  ref,
  uploadBytesResumable,
  type UploadTask,
} from 'firebase/storage';
import { storage } from '../lib/firebase';
import { makeId } from './crypto';
import type { ContentKind } from '../types';

export const MAX_AVATAR_BYTES = 5 * 1024 * 1024; // 5 MB (matches storage.rules)
export const MAX_IMAGE_BYTES = 15 * 1024 * 1024; // 15 MB (matches storage.rules)
export const MAX_VIDEO_BYTES = 50 * 1024 * 1024; // 50 MB (matches storage.rules)

const ALLOWED_IMAGE_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/heic',
  'image/heif',
  'image/avif',
]);

const ALLOWED_VIDEO_TYPES = new Set([
  'video/mp4',
  'video/webm',
  'video/quicktime',
  'video/x-m4v',
  'video/3gpp',
  'video/mov',
]);

export type UploadMediaKind = ContentKind | 'avatar';

export interface UploadProgressSnapshot {
  percent: number;
  bytesTransferred: number;
  totalBytes: number;
}

export interface UploadResult {
  downloadUrl: string;
  storagePath: string;
}

export interface ActiveMediaUpload {
  task: UploadTask;
  promise: Promise<UploadResult>;
  cancel: () => void;
}

function getFileExtension(file: File): string {
  const fromName = file.name.split('.').pop()?.toLowerCase() ?? '';
  if (/^[a-z0-9]{2,5}$/.test(fromName)) return fromName;
  const fromType = file.type.split('/')[1]?.toLowerCase() ?? '';
  if (fromType === 'jpeg') return 'jpg';
  if (fromType === 'quicktime') return 'mov';
  if (/^[a-z0-9]{2,5}$/.test(fromType)) return fromType;
  return file.type.startsWith('video/') ? 'mp4' : 'jpg';
}

export function mapStorageError(error: unknown): string {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code ?? '')
      : '';

  switch (code) {
    case 'storage/unauthorized':
      return 'Upload blocked by Firebase Storage rules. Enable Storage and publish storage.rules in Firebase Console → Storage → Rules.';
    case 'storage/canceled':
      return 'Upload canceled.';
    case 'storage/quota-exceeded':
      return 'Firebase Storage quota exceeded.';
    case 'storage/retry-limit-exceeded':
      return 'Upload timed out. Check your connection and try again.';
    case 'storage/invalid-checksum':
      return 'File transfer was interrupted. Please try uploading again.';
    case 'storage/unknown':
    case 'storage/object-not-found':
      return 'Could not reach Firebase Storage. Make sure Firebase Storage is enabled for your project in the Firebase Console.';
    default:
      return error instanceof Error
        ? error.message.replace(/^Firebase:\s*/i, '')
        : 'Upload failed. Please try again.';
  }
}

export function startMediaUpload(
  file: File,
  options: {
    userId: string;
    kind: UploadMediaKind;
    onProgress: (snapshot: UploadProgressSnapshot) => void;
  }
): ActiveMediaUpload {
  const resolvedType = (
    file.type || (file.name.toLowerCase().endsWith('.mp4') ? 'video/mp4' : 'image/jpeg')
  ).toLowerCase();
  const isImage = ALLOWED_IMAGE_TYPES.has(resolvedType);
  const isVideo = options.kind !== 'avatar' && ALLOWED_VIDEO_TYPES.has(resolvedType);

  if (!isImage && !isVideo) {
    const allowedText =
      options.kind === 'avatar'
        ? 'Only JPG, PNG, WebP, GIF, HEIC, or AVIF images are allowed for profile photos.'
        : 'Only supported image (JPG, PNG, WebP, GIF, HEIC, AVIF) or video (MP4, WebM, MOV, M4V, 3GP) files are allowed.';
    return {
      task: null as unknown as UploadTask,
      promise: Promise.reject(new Error(allowedText)),
      cancel: () => undefined,
    };
  }

  const maxBytes =
    options.kind === 'avatar' ? MAX_AVATAR_BYTES : isVideo ? MAX_VIDEO_BYTES : MAX_IMAGE_BYTES;
  if (file.size > maxBytes) {
    return {
      task: null as unknown as UploadTask,
      promise: Promise.reject(new Error(`File exceeds maximum allowed size (${formatBytes(maxBytes)}).`)),
      cancel: () => undefined,
    };
  }

  const ext = getFileExtension(file);
  const fileName = `${makeId(options.kind)}.${ext}`;
  const storagePath = `media/${options.userId}/${options.kind}/${fileName}`;
  const storageRef = ref(storage, storagePath);

  const task = uploadBytesResumable(storageRef, file, {
    contentType: resolvedType,
  });

  const promise = new Promise<UploadResult>((resolve, reject) => {
    task.on(
      'state_changed',
      (snapshot) => {
        const total = snapshot.totalBytes || file.size || 1;
        const percent = Math.min(100, Math.round((snapshot.bytesTransferred / total) * 100));
        options.onProgress({
          percent,
          bytesTransferred: snapshot.bytesTransferred,
          totalBytes: total,
        });
      },
      (error) => {
        reject(new Error(mapStorageError(error)));
      },
      () => {
        getDownloadURL(task.snapshot.ref)
          .then((downloadUrl) => resolve({ downloadUrl, storagePath }))
          .catch((error) => reject(new Error(mapStorageError(error))));
      }
    );
  });

  return {
    task,
    promise,
    cancel: () => {
      task.cancel();
    },
  };
}

export async function deleteMediaFromStorage(storagePath: string | undefined): Promise<void> {
  if (!storagePath) return;
  try {
    await deleteObject(ref(storage, storagePath));
  } catch (error) {
    // Ignore object-not-found if already deleted
    const code =
      typeof error === 'object' && error !== null && 'code' in error
        ? String((error as { code?: unknown }).code ?? '')
        : '';
    if (code !== 'storage/object-not-found') {
      console.error('Failed to delete Storage object:', storagePath, error);
    }
  }
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
