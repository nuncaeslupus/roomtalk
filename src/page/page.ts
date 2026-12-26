import { PLUGINS } from '#plugins';
import { translatePage } from '../shared/i18n.ts';
import { setUpCheck } from './check-view.ts';
import { byId } from './dom.ts';
import { setUpDrive } from './drive-view.ts';
import { setUpRoom } from './room-view.ts';

const SECTIONS = ['room', 'drive', 'check'] as const;

function show(section: (typeof SECTIONS)[number]): void {
  for (const name of SECTIONS) {
    byId(name).hidden = name !== section;
    byId(`show-${name}`).setAttribute('aria-current', String(name === section));
  }
}

translatePage(document);
setUpCheck();
// Without the plugins there is nothing to talk to yet: only the site check is offered.
if (PLUGINS.length > 1) {
  setUpRoom();
  byId('tabs').hidden = false;
  void setUpDrive();
  for (const name of SECTIONS) byId(`show-${name}`).addEventListener('click', () => show(name));
  show('room');
}
