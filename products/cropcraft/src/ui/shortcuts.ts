// Keyboard shortcuts: Esc reset, Ctrl+S download.

export function initShortcuts(
  onReset: () => void,
  onDownload: () => void,
): () => void {
  function handler(e: KeyboardEvent) {
    if (e.key === 'Escape') {
      e.preventDefault();
      onReset();
    } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
      e.preventDefault();
      onDownload();
    }
  }
  window.addEventListener('keydown', handler);
  return () => window.removeEventListener('keydown', handler);
}