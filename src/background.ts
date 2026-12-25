import { handleAlarm, handleEvent, handleOrder } from './core/runner.ts';
import type { ChatEvent, RoomOrder } from './shared/messages.ts';

chrome.action.onClicked.addListener(() => {
  void chrome.tabs.create({ url: chrome.runtime.getURL('page.html') });
});

chrome.runtime.onMessage.addListener((message: ChatEvent | RoomOrder, sender, reply) => {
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

chrome.alarms.onAlarm.addListener((alarm) => void handleAlarm(alarm.name));
