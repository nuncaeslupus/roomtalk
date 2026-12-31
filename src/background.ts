import { handleEvent, handleOrder, wakeUp } from './core/runner.ts';
import { SAVE_ALARM, saveAll } from './core/saver.ts';
import type { ChatEvent, RoomOrder } from './shared/messages.ts';

chrome.action.onClicked.addListener(() => {
  void chrome.tabs.create({ url: chrome.runtime.getURL('page.html') });
});

chrome.runtime.onMessage.addListener((message: ChatEvent | RoomOrder | { wait: number }, sender, reply) => {
  if ('wait' in message) {
    setTimeout(reply, Math.min(message.wait, 5_000));
    return true;
  }
  // Orders come only from our own page; chat pages can only report events.
  const fromPage = sender.url?.startsWith(chrome.runtime.getURL('')) ?? false;
  if ('order' in message) {
    if (!fromPage) return false;
    void handleOrder(message).then(reply);
  } else {
    void handleEvent(message, sender.tab?.id).then(reply);
  }
  return true;
});

chrome.alarms.onAlarm.addListener(({ name }) => void (name === SAVE_ALARM ? saveAll() : wakeUp()));

// Every change of a room, and new access to a storage, is a reason to look for something to save.
chrome.storage.onChanged.addListener((changes) => {
  if (Object.keys(changes).some((key) => key.startsWith('room:') || key.startsWith('drive'))) void saveAll();
});
const begin = (): void => void wakeUp().then(saveAll);
chrome.runtime.onStartup.addListener(begin);
chrome.runtime.onInstalled.addListener(begin);
