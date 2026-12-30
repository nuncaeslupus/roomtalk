import { translatePage } from '../shared/i18n.ts';
import { setUpCheck } from './check-view.ts';
import { setUpDrive } from './drive-view.ts';
import { setUpLanguage } from './language.ts';
import { setUpRooms } from './rooms-view.ts';

translatePage(document);
setUpLanguage();
setUpRooms();
setUpCheck();
setUpDrive();
