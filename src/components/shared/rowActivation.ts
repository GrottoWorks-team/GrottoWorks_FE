import type { KeyboardEvent, MouseEvent } from 'react'

/**
 * 08/12/2026: bảng nào cũng phải mở được chi tiết của từng dòng. Phần tử tương tác
 * nằm trong ô (nút Sửa/Duyệt, link, ô nhập…) không được kích hoạt mở chi tiết — nếu
 * không, dialog vừa mở sẽ bị thao tác của nút làm đóng/điều hướng.
 */
const INTERACTIVE_SELECTOR =
  'button, a, input, select, textarea, label, [role="button"], [data-row-action]'

export function isInteractiveTarget(target: EventTarget | null): boolean {
  return target instanceof HTMLElement && target.closest(INTERACTIVE_SELECTOR) !== null
}

/** Props để gắn vào `<tr>`/`<li>`: bấm/kbd Enter hoặc Space thì mở chi tiết dòng. */
export function rowActivation<T>(row: T, onOpen: (row: T) => void) {
  return {
    onClick: (event: MouseEvent<HTMLElement>) => {
      if (isInteractiveTarget(event.target)) return
      onOpen(row)
    },
    onKeyDown: (event: KeyboardEvent<HTMLElement>) => {
      if (event.key !== 'Enter' && event.key !== ' ') return
      if (isInteractiveTarget(event.target)) return
      event.preventDefault()
      onOpen(row)
    },
    tabIndex: 0,
  }
}

/** Class dùng chung cho dòng bấm được. */
export const CLICKABLE_ROW = 'cursor-pointer transition-colors hover:bg-gw-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40'
