// 07/12/2026 — "tiêu chí hoàn thành" của nhiệm vụ là DANH SÁCH (mỗi dòng một tiêu chí), không phải một khối chữ.
// BE vẫn lưu 1 cột `completion_criteria` (text) nên các hàm dưới đây là nguồn duy nhất tách/gộp.
export const CRITERIA_MAX_LENGTH = 4000

/** Tách text BE → danh sách tiêu chí (bỏ dòng trống, trim từng dòng). */
export function splitCriteria(raw: string | null | undefined): string[] {
  return (raw ?? '')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
}

/** Gộp danh sách tiêu chí → text gửi BE; rỗng → null. */
export function joinCriteria(lines: readonly string[]): string | null {
  const text = lines
    .map((line) => line.trim())
    .filter(Boolean)
    .join('\n')
    .slice(0, CRITERIA_MAX_LENGTH)
  return text || null
}

/** Dòng cho editor: text rỗng vẫn trả 1 dòng trống để người dùng gõ ngay. */
export function criteriaEditorLines(raw: string | null | undefined): string[] {
  const lines = splitCriteria(raw)
  return lines.length > 0 ? lines : ['']
}
