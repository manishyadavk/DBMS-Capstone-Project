import { supabase } from '../lib/supabase';
import { ACCEPTED_IMAGE_TYPES, MAX_UPLOAD_BYTES } from '../lib/constants';

export type Bucket = 'cleaning-evidence' | 'complaint-photos';

export function validateImage(file: File): string | null {
  if (!ACCEPTED_IMAGE_TYPES.includes(file.type)) return 'Only JPEG, PNG or WebP images are allowed.';
  if (file.size > 20 * 1024 * 1024) return 'Image is too large (max 20 MB before compression).';
  return null;
}

/**
 * Downscale large photos (phone cameras produce 4–12 MB files) to max 1600px
 * JPEG before uploading. Small files are uploaded unchanged.
 */
async function prepareImage(file: File): Promise<Blob> {
  if (file.size <= 1.5 * 1024 * 1024 || typeof createImageBitmap === 'undefined') return file;
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext('2d')?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.82));
    return blob && blob.size < file.size ? blob : file;
  } catch {
    return file;
  }
}

function extensionFor(type: string) {
  return type === 'image/png' ? 'png' : type === 'image/webp' ? 'webp' : 'jpg';
}

export const storageService = {
  /** Uploads to "<folder>/<random>.<ext>" and returns the object path. */
  async uploadImage(bucket: Bucket, folder: string, file: File): Promise<string> {
    const problem = validateImage(file);
    if (problem) throw new Error(problem);
    const body = await prepareImage(file);
    if (body.size > MAX_UPLOAD_BYTES) throw new Error('Image is larger than 5 MB even after compression.');
    const type = body.type || file.type;
    const path = `${folder}/${crypto.randomUUID()}.${extensionFor(type)}`;
    const { error } = await supabase.storage.from(bucket).upload(path, body, {
      contentType: type,
      cacheControl: '3600',
      upsert: false,
    });
    if (error) throw error;
    return path;
  },

  async remove(bucket: Bucket, paths: string[]) {
    if (!paths.length) return;
    const { error } = await supabase.storage.from(bucket).remove(paths);
    if (error) throw error;
  },

  /** Private buckets: generate short-lived signed URLs. Missing objects map to null. */
  async signedUrls(bucket: Bucket, paths: string[], expiresIn = 3600): Promise<Record<string, string | null>> {
    if (!paths.length) return {};
    const { data, error } = await supabase.storage.from(bucket).createSignedUrls(paths, expiresIn);
    if (error) throw error;
    const out: Record<string, string | null> = {};
    for (const p of paths) out[p] = null;
    for (const item of data ?? []) if (item.path) out[item.path] = item.error ? null : item.signedUrl;
    return out;
  },
};
