import { PLUGINS } from '#plugins';
import { ChatPage } from './core/chat.ts';
import type { ChatOrder } from './shared/messages.ts';
import { answerProbe, type ProbeRequest } from './site-check/probe.ts';

const plugin = PLUGINS.find((item) => item.origin === location.origin);
const chat = plugin && new ChatPage(document, plugin, (event) => chrome.runtime.sendMessage(event));

// Only this extension can send these messages: web pages have no way in.
chrome.runtime.onMessage.addListener((message: ProbeRequest | ChatOrder, _sender, reply) => {
  if ('probe' in message) reply(answerProbe(document, message));
  else if (chat && message.chat === 'read') reply(chat.readAfter(message));
  else if (chat) {
    chat.handle(message);
    reply(true);
  }
});
