import { CHATBOTS } from '../shared/chatbots.ts';
import { t, translatePage, type MessageKey } from '../shared/i18n.ts';
import { checkSite, newReport, type SiteReport, type Step } from '../site-check/run.ts';

const STEP_TEXT: Record<Step, MessageKey> = {
  opening: 'stepOpening',
  typing: 'stepTyping',
  byHand: 'stepByHand',
  answering: 'stepAnswering',
  covered: 'stepCovered',
  finished: 'stepFinished',
  failed: 'stepFailed',
};

const byId = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;

async function runCheck(): Promise<void> {
  const start = byId<HTMLButtonElement>('start');
  start.disabled = true;
  byId('result').hidden = true;
  byId('progress').replaceChildren();

  const sites: SiteReport[] = [];
  for (const chatbot of CHATBOTS) {
    const line = byId('progress').appendChild(document.createElement('li'));
    sites.push(
      await checkSite(chatbot, (step) => {
        line.className = step;
        line.textContent = t(STEP_TEXT[step], chatbot.name);
      }),
    );
  }

  const text = JSON.stringify(newReport(sites), null, 1);
  const download = byId<HTMLAnchorElement>('download');
  URL.revokeObjectURL(download.href);
  download.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  download.download = 'roomtalk-site-check.json';
  byId('preview').textContent = text;
  byId('result').hidden = false;
  start.disabled = false;
}

translatePage(document);
byId('start').addEventListener('click', () => void runCheck());
