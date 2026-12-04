/** Fullskjerm via Fullscreen API. */

export function toggleFullscreen(): void {
  if (typeof document === 'undefined') return;
  if (document.fullscreenElement != null) {
    void document.exitFullscreen().catch(() => undefined);
  } else if (document.documentElement.requestFullscreen != null) {
    void document.documentElement.requestFullscreen().catch(() => undefined);
  }
}

export function isFullscreen(): boolean {
  return typeof document !== 'undefined' && document.fullscreenElement != null;
}
