import { uploadImage, uploadVideo } from "../api/client";

/** A return's proof is 1–3 photos or one short video, never both. The backend checks the same limits. */
export const EVIDENCE_ACCEPT = "image/jpeg,image/png,video/mp4,video/quicktime";
const MAX_PHOTOS = 3;
const MB = 1024 * 1024;

export const isVideo = (file: Pick<File, "type">) => file.type.startsWith("video/");
export const evidenceFull = (files: readonly File[]) => files.length >= MAX_PHOTOS || files.some(isVideo);
export const evidenceText = (files: readonly File[]) => (files.some(isVideo) ? "1 video" : `${files.length} ảnh`);

/** Adds the picked files that fit; `error` says why the last refused one did not. */
export function addEvidence(files: readonly File[], picked: readonly File[]): { files: File[]; error: string } {
  const next = [...files];
  let error = "";
  for (const file of picked) {
    if (!EVIDENCE_ACCEPT.split(",").includes(file.type)) error = "Định dạng tệp chưa hỗ trợ. Vui lòng chọn ảnh JPG, PNG hoặc video MP4, MOV.";
    else if (!isVideo(file) && file.size > 8 * MB) error = "Ảnh vượt quá dung lượng cho phép (tối đa 8 MB).";
    else if (file.size > 30 * MB) error = "Video vượt quá dung lượng cho phép (tối đa 30 MB).";
    else if (evidenceFull(next) || (isVideo(file) && next.length > 0)) error = `Chỉ được tải lên tối đa ${MAX_PHOTOS} ảnh hoặc 1 video.`;
    else next.push(file);
  }
  return { files: next, error };
}

export async function uploadEvidence(files: readonly File[]): Promise<{ photo_ids: string[]; video_id: string | null }> {
  const video = files.find(isVideo);
  if (video) return { photo_ids: [], video_id: await uploadVideo(video) };
  return { photo_ids: await Promise.all(files.map(uploadImage)), video_id: null };
}
