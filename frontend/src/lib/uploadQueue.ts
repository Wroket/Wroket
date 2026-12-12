/**
 * Sequential file upload queue (avoids parallel memory spikes on Cloud Run 256Mi).
 */

export interface UploadQueueResult<T> {
  results: T[];
  errors: Array<{ file: File; error: Error }>;
}

/**
 * Upload files one after another; continues after individual failures.
 */
export async function uploadSequentially<T>(
  files: File[],
  uploadOne: (file: File, index: number) => Promise<T>,
  onProgress?: (done: number, total: number) => void,
): Promise<UploadQueueResult<T>> {
  const results: T[] = [];
  const errors: Array<{ file: File; error: Error }> = [];
  const total = files.length;
  for (let i = 0; i < files.length; i++) {
    const file = files[i]!;
    try {
      results.push(await uploadOne(file, i));
    } catch (err) {
      errors.push({
        file,
        error: err instanceof Error ? err : new Error(String(err)),
      });
    }
    onProgress?.(i + 1, total);
  }
  return { results, errors };
}

/**
 * Cap a file list to remaining capacity; returns selected + overflow count.
 */
export function takeUpToCapacity(files: FileList | File[], remaining: number): {
  selected: File[];
  overflow: number;
} {
  const list = Array.from(files);
  if (remaining <= 0) return { selected: [], overflow: list.length };
  if (list.length <= remaining) return { selected: list, overflow: 0 };
  return { selected: list.slice(0, remaining), overflow: list.length - remaining };
}
