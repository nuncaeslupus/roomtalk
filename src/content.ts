import { answerProbe, type ProbeRequest } from './site-check/probe.ts';

// Only this extension can send these messages: web pages have no way in.
chrome.runtime.onMessage.addListener((message: ProbeRequest, _sender, reply) => {
  reply(answerProbe(document, message));
});
