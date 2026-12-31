/**
 * Runs in the world of the page, before its own code. Chrome gives no frames to a tab that nobody sees, and the sites
 * write their answers frame by frame, so the text would stay in the middle until somebody looks. While Roomtalk waits
 * for an answer it asks for frames with an event. In a tab that is seen, and with no such event, nothing changes.
 */
const FRAMES = 5;
const waiting = new Map<number, FrameRequestCallback>();
const request = window.requestAnimationFrame.bind(window);
const cancel = window.cancelAnimationFrame.bind(window);

window.requestAnimationFrame = (callback) => {
  const id = request((time) => {
    if (waiting.delete(id)) callback(time);
  });
  waiting.set(id, callback);
  return id;
};
window.cancelAnimationFrame = (id) => {
  waiting.delete(id);
  cancel(id);
};

function drawOne(): void {
  for (const [id, callback] of [...waiting]) {
    // An earlier one can cancel it.
    if (!waiting.delete(id)) continue;
    cancel(id);
    try {
      callback(performance.now());
    } catch (error) {
      reportError(error);
    }
  }
}

// Messages, not timers: Chrome slows down the timers of a hidden tab.
const channel = new MessageChannel();
let left = 0;
channel.port1.onmessage = () => {
  if (!document.hidden || left <= 0) return;
  left -= 1;
  drawOne();
  if (left > 0) channel.port2.postMessage(null);
};
document.addEventListener('roomtalk-frames', () => {
  if (!document.hidden) return;
  const isIdle = left <= 0;
  left = FRAMES;
  if (isIdle) channel.port2.postMessage(null);
});
