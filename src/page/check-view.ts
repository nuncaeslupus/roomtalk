import { CHATBOTS } from '../shared/chatbots.ts';
import { t, type MessageKey } from '../shared/i18n.ts';
import { byId, offerFile } from './dom.ts';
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
  offerFile('download', 'roomtalk-site-check.json', text);
  byId('preview').textContent = text;
  byId('result').hidden = false;
  start.disabled = false;
}

export function setUpCheck(): void {
  byId('start').addEventListener('click', () => void runCheck());
}
