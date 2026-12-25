import { PLUGINS } from '#plugins';
import { translatePage } from '../shared/i18n.ts';
import { setUpCheck } from './check-view.ts';
import { byId } from './dom.ts';
import { setUpRoom } from './room-view.ts';

function show(section: 'room' | 'check'): void {
  for (const name of ['room', 'check']) {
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
  byId('show-room').addEventListener('click', () => show('room'));
  byId('show-check').addEventListener('click', () => show('check'));
  show('room');
}
