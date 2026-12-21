import type { Job } from "@jobsmith/core"

export type ResumeFile = { name: string; mediaType: string } & (
  | { path: string }
  | { bytes: Uint8Array }
)

export type ResumeProvider = (userId: string, job: Job) => Promise<
  | { ok: true; file: ResumeFile }
  | { ok: false; reason: string }
>

// The composition layer supplies the authorized upload from private storage.
export function basicResumeProvider(upload: { userId: string; file: ResumeFile } | null): ResumeProvider {
  return async userId => {
    if (!upload || !userId || upload.userId !== userId) {
      return { ok: false, reason: "Upload your resume before applying." }
    }
    const { file } = upload
    if (!file.name.trim() || /[/\\]/.test(file.name) || !file.mediaType.trim() ||
        !("path" in file ? file.path.trim() : file.bytes.length)) {
      return { ok: false, reason: "Replace the invalid resume upload." }
    }
    return { ok: true, file }
  }
}
