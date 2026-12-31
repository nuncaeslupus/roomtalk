import { loadPageLanguage, translatePage } from '../shared/i18n.ts';
import { setUpCheck } from './check-view.ts';
import { setUpDrive } from './drive-view.ts';
import { setUpLanguage } from './language.ts';
import { setUpRooms } from './rooms-view.ts';

// Without the file of that language, the one of the browser is good.
void loadPageLanguage().catch(() => {}).then(() => {
  translatePage(document);
  setUpLanguage();
  setUpRooms();
  setUpCheck();
  setUpDrive();
});
