// A frame of a window that is never shown (offscreen rendering), as the
// preview's page pictures and the gallery's thumbnails take theirs: such a
// window gives its frames as they are painted (capturePage does not work on it).
import type { NativeImage, WebContents } from "electron";

/** How long to wait before asking for another frame: one frame at 30 per second. */
const FRAME_MS = 34;

/**
 * The first frame `contents` paints that `fits`, or `message` as an error
 * after `timeoutMs`. Asking for a frame (invalidate) paints at once, within
 * the call, the frame painted last: one that does not fit is asked for again
 * a frame later, never from within the handler, which would call itself
 * without end and hold the main process. Given up, it stops
 * listening: nothing is left to ask for frames.
 */
export function paintedFrame(
  contents: WebContents,
  fits: (frame: NativeImage) => boolean,
  message: string,
  timeoutMs = 5000,
): Promise<NativeImage> {
  return new Promise<NativeImage>((resolve, reject) => {
    let again: NodeJS.Timeout | undefined;
    const stop = () => {
      clearTimeout(timer);
      clearTimeout(again);
      contents.off("paint", paint);
    };
    const timer = setTimeout(() => {
      stop();
      reject(new Error(message));
    }, timeoutMs);
    const paint = (_event: unknown, _dirty: Electron.Rectangle, frame: NativeImage) => {
      if (fits(frame)) {
        stop();
        resolve(frame);
        return;
      }
      clearTimeout(again);
      again = setTimeout(() => {
        if (!contents.isDestroyed()) contents.invalidate();
      }, FRAME_MS);
    };
    contents.on("paint", paint);
    contents.invalidate();
  });
}
