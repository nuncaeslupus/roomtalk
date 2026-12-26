import { translatePage } from '../shared/i18n.ts';
import { setUpCheck } from './check-view.ts';
import { byId } from './dom.ts';
import { setUpDrive } from './drive-view.ts';
import { setUpRooms } from './rooms-view.ts';

const SECTIONS = ['rooms', 'drive', 'check'] as const;

function show(section: (typeof SECTIONS)[number]): void {
  for (const name of SECTIONS) {
    byId(name).hidden = name !== section;
    byId(`show-${name}`).setAttribute('aria-current', String(name === section));
  }
}

translatePage(document);
setUpRooms();
setUpCheck();
void setUpDrive();
for (const name of SECTIONS) byId(`show-${name}`).addEventListener('click', () => show(name));
show('rooms');
