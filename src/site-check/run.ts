/** Leads the check from the extension page: one site after another, each in its own tab. */
import type { Chatbot, ChatbotId } from '../shared/chatbots.ts';
import type { Look, ProbeRequest } from './probe.ts';
import { TEST_QUESTION } from './question.ts';

export type Step = 'opening' | 'typing' | 'byHand' | 'answering' | 'finished' | 'failed';

export interface SiteReport {
  id: ChatbotId;
  error: string | null;
  composer: string | null;
  sendButton: string | null;
  /** Masked copies of the page at each moment. */
  pages: Record<string, string>;
  /** What changed on the page over time. */
  timeline: { seconds: number; look: Look }[];
}

export interface Report {
  version: 1;
  browser: string;
  language: string;
  sites: SiteReport[];
}

const POLL_MS = 500;
const QUIET_MS = 6_000;
const OPEN_MS = 45_000;
const BY_HAND_MS = 120_000;
const ANSWER_MS = 180_000;

const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

/** In the background, next to this page, as the chats of a room. */
async function openTab(url: string): Promise<number> {
  const own = await chrome.tabs.getCurrent();
  const tab = await chrome.tabs.create({ url, active: false, ...(own && { index: own.index + 1, openerTabId: own.id }) });
  return tab.id!;
}

export async function checkSite(chatbot: Chatbot, onStep: (step: Step) => void): Promise<SiteReport> {
  const report: SiteReport = { id: chatbot.id, error: null, composer: null, sendButton: null, pages: {}, timeline: [] };
  try {
    onStep('opening');
    const tabId = await openTab(chatbot.newChatUrl);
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

    onStep('typing');
    const before = await ask<Look>({ probe: 'look' });
    report.composer = await ask({ probe: 'type', text: TEST_QUESTION });
    await sleep(1_000);
    report.pages.typed = await ask({ probe: 'copy' });
    report.sendButton = report.composer ? await ask<string | null>({ probe: 'send' }) : null;

    // The question itself shows the code once; wait for it, whoever pressed the button.
    const sent = async (): Promise<boolean> => {
      const now = await ask<Look>({ probe: 'look' });
      return now.composerEmpty === true && now.codes > before.codes;
    };
    const sentAlone = report.sendButton !== null && (await until(8_000, '', sent).then(() => true, () => false));
    if (!sentAlone) {
      onStep('byHand');
      await chrome.tabs.update(tabId, { active: true });
      await until(BY_HAND_MS, 'the question was not sent', sent);
    }
    onStep('answering');
    await watchAnswer();
    report.pages.finished = await ask({ probe: 'copy' });
    await chrome.tabs.remove(tabId);
    onStep('finished');

    async function watchAnswer(): Promise<void> {
      const start = Date.now();
      let last = '';
      let quietSince = start;
      let first: number | null = null;
      while (Date.now() - start < ANSWER_MS) {
        const seen = await ask<Look>({ probe: 'look' });
        const now = JSON.stringify(seen);
        if (now !== last) {
          report.timeline.push({ seconds: (Date.now() - start) / 1000, look: seen });
          last = now;
          quietSince = Date.now();
        }
        first ??= seen.textLength;
        if (!report.pages.writing && seen.textLength > first + 40) {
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
    browser: /(Edg|Firefox)\/\d+/.exec(navigator.userAgent)?.[0] ?? /Chrome\/\d+/.exec(navigator.userAgent)?.[0] ?? '',
    language: navigator.language,
    sites,
  };
}
