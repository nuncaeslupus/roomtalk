import { CHATBOTS } from '../shared/chatbots.ts';
import { t, type MessageKey } from '../shared/i18n.ts';
import { byId, offerFile } from './dom.ts';
import { checkSite, newReport, type Step } from '../site-check/run.ts';

const STEP_TEXT: Record<Step, MessageKey> = {
  opening: 'stepOpening',
  typing: 'stepTyping',
  byHand: 'stepByHand',
  answering: 'stepAnswering',
  finished: 'stepFinished',
  failed: 'stepFailed',
};


async function runCheck(): Promise<void> {
  const start = byId<HTMLButtonElement>('start');
  start.disabled = true;
  byId('result').hidden = true;
  byId('progress').replaceChildren();

  const chatbot = CHATBOTS.find(({ id }) => id === byId<HTMLSelectElement>('check-site').value)!;
  const line = byId('progress').appendChild(document.createElement('li'));
  const site = await checkSite(chatbot, (step) => {
    line.className = step;
    line.textContent = t(STEP_TEXT[step], chatbot.name);
  });

  const text = JSON.stringify(newReport([site]), null, 1);
  offerFile('download', `roomtalk-check-${chatbot.id}.json`, text);
  byId('preview').textContent = text;
  byId('result').hidden = false;
  start.disabled = false;
}

export function setUpCheck(): void {
  for (const { id, name } of CHATBOTS) byId<HTMLSelectElement>('check-site').add(new Option(name, id));
  byId('start').addEventListener('click', () => void runCheck());
}
