export const MAX_UPLOAD_BYTES = 50 * 1024 * 1024;

export const UPLOAD_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "video/mp4",
  "video/webm",
  "video/quicktime",
];

export interface UploadValidation {
  valid: File[];
  error: string | null;
}

export function validateUploadFiles(files: File[]): UploadValidation {
  const valid: File[] = [];
  const problems: string[] = [];

  for (const file of files) {
    if (!UPLOAD_TYPES.includes(file.type)) {
      problems.push(`${file.name} is not a supported type`);
    } else if (file.size > MAX_UPLOAD_BYTES) {
      problems.push(`${file.name} is over 50 MB`);
    } else if (file.size === 0) {
      problems.push(`${file.name} is empty`);
    } else {
      valid.push(file);
    }
  }

  const error =
    problems.length > 0
      ? `${problems.slice(0, 3).join(". ")}${
          problems.length > 3 ? ` and ${problems.length - 3} more` : ""
        }.`
      : null;

  return { valid, error };
}
