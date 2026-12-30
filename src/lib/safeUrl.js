export function safeUrl(value) {
  if (typeof value !== 'string' || !value || /\s|\\/.test(value)) return undefined
  try {
    const url = new URL(value)
    return ['https:', 'http:'].includes(url.protocol) && !url.username && !url.password ? url.href : undefined
  } catch { return undefined }
}
