const BLANK = /^[ \t\n\r\u00a0\u3000\u200b\ufeff]*$/

export function isBlank(text: string): boolean {
  return BLANK.test(text)
}
