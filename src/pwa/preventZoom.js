/**
 * Stops accidental pinch zoom on phones so FlatMate behaves like an installed app.
 * Safari on iPhone ignores `user-scalable=no` in the viewport tag, so its pinch gesture events are cancelled here.
 * Double-tap zoom is turned off with `touch-action: manipulation` (index.css), and inputs use 16px text so iOS
 * never auto-zooms into a field. Only touch devices are affected: desktop browser zoom (Ctrl/Cmd +) still works.
 */
export function preventZoom() {
  if (typeof window === 'undefined' || !window.matchMedia?.('(pointer: coarse)').matches) return
  const stop = (event) => event.preventDefault()
  // iOS Safari pinch gestures
  document.addEventListener('gesturestart', stop, { passive: false })
  document.addEventListener('gesturechange', stop, { passive: false })
  // Two-finger moves (pinch) in other mobile browsers that ignore the viewport tag
  document.addEventListener('touchmove', (event) => { if (event.touches.length > 1) event.preventDefault() }, { passive: false })
}
