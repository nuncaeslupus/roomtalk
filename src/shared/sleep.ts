/** In a tab that nobody sees, Chrome runs the timers once per second, and after five minutes once per minute. The background has no such limit. */
export const sleep = (ms: number): Promise<void> =>
  new Promise((resolve) => {
    setTimeout(resolve, ms);
    // After an update of the extension its old pages have no way to the background.
    if (globalThis.document?.hidden && globalThis.chrome?.runtime?.id) void chrome.runtime.sendMessage({ wait: ms }).then(() => resolve(), () => {});
  });
