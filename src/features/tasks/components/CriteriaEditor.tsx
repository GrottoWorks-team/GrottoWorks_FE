// 07/12/2026 — editor nhiều tiêu chí hoàn thành (thêm/xoá từng dòng).
// BE lưu 1 chuỗi text, mỗi tiêu chí một dòng; component này giữ danh sách dòng và gộp lại khi đổi.
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Plus, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { criteriaEditorLines, joinCriteria } from '../criteria'

export function CriteriaEditor({
  id,
  value,
  onChange,
  disabled,
}: {
  id?: string
  value: string
  onChange: (text: string) => void
  disabled?: boolean
}) {
  const { t } = useTranslation()
  const [lines, setLines] = useState<string[]>(() => criteriaEditorLines(value))

  // Đồng bộ khi mở dialog với dữ liệu khác (không ghi đè trong lúc người dùng đang gõ cùng giá trị).
  useEffect(() => {
    const next = criteriaEditorLines(value)
    const current = joinCriteria(lines) ?? ''
    if ((joinCriteria(next) ?? '') !== current) setLines(next)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value])

  const emit = (next: string[]) => {
    setLines(next)
    onChange(joinCriteria(next) ?? '')
  }

  const updateAt = (index: number, text: string) =>
    emit(lines.map((line, i) => (i === index ? text : line)))

  return (
    <div className="space-y-2">
      {lines.map((line, index) => (
        <div key={index} className="flex items-center gap-2">
          <span className="w-5 shrink-0 text-right font-mono text-[10px] text-muted-foreground">
            {index + 1}.
          </span>
          <Input
            id={index === 0 ? id : undefined}
            value={line}
            disabled={disabled}
            maxLength={500}
            placeholder={t('features.tasks.completionCriteriaHint', {
              defaultValue: 'Ví dụ: Khung hang dựng xong và được kiểm tra chắc chắn',
            })}
            onChange={(event) => updateAt(index, event.target.value)}
          />
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={disabled || lines.length === 1}
            aria-label={t('common.remove')}
            onClick={() => emit(lines.filter((_, i) => i !== index))}
          >
            <Trash2 className="size-3.5 text-destructive" />
          </Button>
        </div>
      ))}
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={disabled}
        onClick={() => setLines((prev) => [...prev, ''])}
      >
        <Plus className="size-3.5" />
        {t('features.tasks.addCriterion', { defaultValue: 'Thêm tiêu chí' })}
      </Button>
      {/* <p className="text-[11px] text-muted-foreground">
        {t('features.tasks.criteriaMultiHint', {
          defaultValue: 'Mỗi dòng là một tiêu chí nghiệm thu riêng; nhiệm vụ chỉ hoàn thành khi đáp ứng đủ.',
        })}
      </p> */}
    </div>
  )
}
