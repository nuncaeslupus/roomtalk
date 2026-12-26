/** Leads the check from the extension page: one site after another, each in its own window. */
import type { Chatbot, ChatbotId } from '../shared/chatbots.ts';
import type { Look, ProbeRequest } from './probe.ts';
import { testQuestion } from './question.ts';

export type Step = 'opening' | 'typing' | 'byHand' | 'answering' | 'covered' | 'finished' | 'failed';

export interface SiteReport {
  id: ChatbotId;
  error: string | null;
  composer: string | null;
  sendButton: string | null;
  /** Masked copies of the page at each moment. */
  pages: Record<string, string>;
  /** What changed on the page over time, for each of the two questions. */
  timeline: { question: 1 | 2; seconds: number; look: Look }[];
}

export interface Report {
  version: 1;
  chrome: string;
  language: string;
  sites: SiteReport[];
}

const POLL_MS = 500;
const QUIET_MS = 6_000;
const OPEN_MS = 45_000;
const BY_HAND_MS = 120_000;
const ANSWER_MS = 180_000;

const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

/** On the right half of the screen where this page is, so that both stay visible. */
async function openBeside(url: string): Promise<{ windowId: number; tabId: number }> {
  const { availLeft, availTop, availWidth, availHeight } = screen as Screen & { availLeft: number; availTop: number };
  const width = Math.max(500, Math.floor(availWidth / 2));
  const opened = await chrome.windows
    .create({ url, width, height: availHeight, left: availLeft + availWidth - width, top: availTop })
    // Chrome refuses a position that it considers off screen: let it choose.
    .catch(() => chrome.windows.create({ url }));
  const tabId = opened?.tabs?.[0]?.id;
  if (opened?.id === undefined || tabId === undefined) throw new Error('window did not open');
  return { windowId: opened.id, tabId };
}

export async function checkSite(chatbot: Chatbot, onStep: (step: Step) => void): Promise<SiteReport> {
  const report: SiteReport = { id: chatbot.id, error: null, composer: null, sendButton: null, pages: {}, timeline: [] };
  const own = await chrome.windows.getCurrent();
  try {
    onStep('opening');
    const { windowId, tabId } = await openBeside(chatbot.newChatUrl);
    const ask = <T>(request: ProbeRequest): Promise<T> => chrome.tabs.sendMessage<ProbeRequest, T>(tabId, request);

    await until(OPEN_MS, 'the page did not load', async () => {
      const seen = await ask<Look>({ probe: 'look' }).catch(() => null);
      return seen !== null && seen.composerEmpty !== null;
    }).catch(async (error: unknown) => {
      report.pages.unknown = await ask<string>({ probe: 'copy' }).catch(() => '');
      throw error;
    });
    await sleep(2_000);
    report.pages.before = await ask({ probe: 'copy' });

    await askQuestion(1);

    // The second answer is written while this page covers the chat.
    onStep('covered');
    await askQuestion(2, async () => {
      await chrome.windows.update(own.id!, { state: 'maximized', focused: true });
    });
    await chrome.windows.update(own.id!, { state: 'normal' });
    await chrome.windows.update(windowId, { focused: true });
    onStep('finished');

    async function askQuestion(question: 1 | 2, afterSending?: () => Promise<void>): Promise<void> {
      if (question === 1) onStep('typing');
      const before = await ask<Look>({ probe: 'look' });
      const text = testQuestion(question);
      report.composer = await ask({ probe: 'type', text });
      await sleep(1_000);
      if (question === 1) report.pages.typed = await ask({ probe: 'copy' });
      const sendButton = report.composer ? await ask<string | null>({ probe: 'send' }) : null;
      report.sendButton = sendButton;

      // The question itself shows the code once; wait for it, whoever pressed the button.
      const sent = async (): Promise<boolean> => {
        const now = await ask<Look>({ probe: 'look' });
        return now.composerEmpty === true && now.codes > before.codes;
      };
      const sentAlone = sendButton !== null && (await until(8_000, '', sent).then(() => true, () => false));
      if (!sentAlone) {
        onStep('byHand');
        await until(BY_HAND_MS, 'the question was not sent', sent);
      }
      await afterSending?.();
      if (question === 1) onStep('answering');
      await watchAnswer(question);
      report.pages[`finished${question}`] = await ask({ probe: 'copy' });
    }

    async function watchAnswer(question: 1 | 2): Promise<void> {
      const start = Date.now();
      let last = '';
      let quietSince = start;
      let first: number | null = null;
      while (Date.now() - start < ANSWER_MS) {
        const seen = await ask<Look>({ probe: 'look' });
        const now = JSON.stringify(seen);
        if (now !== last) {
          report.timeline.push({ question, seconds: (Date.now() - start) / 1000, look: seen });
          last = now;
          quietSince = Date.now();
        }
        first ??= seen.textLength;
        if (question === 1 && !report.pages.writing && seen.textLength > first + 40) {
          report.pages.writing = await ask({ probe: 'copy' });
        }
        if (Date.now() - quietSince > QUIET_MS && seen.textLength > first) return;
        await sleep(POLL_MS);
      }
    }
  } catch (error) {
    report.error = error instanceof Error ? error.message : 'unknown';
    onStep('failed');
  }
  return report;
}

async function until(limit: number, problem: string, test: () => Promise<boolean>): Promise<void> {
  const end = Date.now() + limit;
  while (Date.now() < end) {
    if (await test()) return;
    await sleep(POLL_MS);
  }
  throw new Error(problem);
}

export function newReport(sites: SiteReport[]): Report {
  return {
    version: 1,
    chrome: /Chrome\/(\d+)/.exec(navigator.userAgent)?.[1] ?? '',
    language: navigator.language,
    sites,
  };
}
