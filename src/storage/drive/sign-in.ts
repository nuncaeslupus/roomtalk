/** Google's sign-in and folder chooser. Both are pages of Google: no outside code is loaded here. */
import { StorageError } from '../types.ts';
import { CLIENT_ID } from './google-app.ts';

/** Only files that Roomtalk made or that the user chose with it. */
const SCOPE = 'https://www.googleapis.com/auth/drive.file';
const TOKEN_KEY = 'driveToken';

interface Token {
  value: string;
  expires: number;
}

/**
 * Where Google sends its answer. Google asks who owns the address that Firefox gives to an extension, and nobody can
 * prove it, so Firefox also takes an address of this computer. No program listens there: Firefox stops at the address.
 */
function answerAddress(isFirefox: boolean): string {
  const own = chrome.identity.getRedirectURL();
  return isFirefox ? `http://127.0.0.1/mozoauth2/${new URL(own).hostname.split('.')[0]}` : own;
}

async function ask(options: Record<string, string>, interactive: boolean): Promise<URLSearchParams> {
  const isFirefox = chrome.runtime.getURL('').startsWith('moz-extension:');
  const state = crypto.randomUUID();
  const query = new URLSearchParams({
    client_id: CLIENT_ID, redirect_uri: answerAddress(isFirefox), scope: SCOPE, state, ...options,
  });
  const url = `https://accounts.google.com/o/oauth2/v2/auth?${query}`;
  // Google goes back to us with a script, so Chrome must not give up at the first page. Firefox refuses options that it does not know.
  const patience = interactive || isFirefox ? {} : { abortOnLoadForNonInteractive: false, timeoutMsForNonInteractive: 10_000 };
  const address = await chrome.identity.launchWebAuthFlow({ url, interactive, ...patience }).catch(() => undefined);
  if (!address) throw new StorageError(interactive ? 'cancelled' : 'sign-in');

  const { search, hash } = new URL(address);
  const answer = new URLSearchParams([...new URLSearchParams(search), ...new URLSearchParams(hash.slice(1))]);
  if (answer.get('state') !== state) throw new StorageError('refused', 'state');
  const error = answer.get('error');
  if (error) throw new StorageError(error === 'access_denied' ? 'cancelled' : 'sign-in', error);
  return answer;
}

/** The access lasts one hour and lives only in memory: it is gone when Chrome closes. */
async function keep(answer: URLSearchParams): Promise<string> {
  const value = answer.get('access_token');
  if (!value) throw new StorageError('refused', 'no access');
  const token: Token = { value, expires: Date.now() + (Number(answer.get('expires_in')) - 60) * 1000 };
  await chrome.storage.session.set({ [TOKEN_KEY]: token });
  return value;
}

/** Several readers can need access at the same moment: they share one request. */
let silent: Promise<string> | null = null;

export async function access(account: string | null, interactive = false): Promise<string> {
  const token = (await chrome.storage.session.get(TOKEN_KEY))[TOKEN_KEY] as Token | undefined;
  if (token && token.expires > Date.now()) return token.value;
  const hint: Record<string, string> = account ? { login_hint: account } : {};
  try {
    silent ??= ask({ response_type: 'token', prompt: 'none', ...hint }, false).then(keep).finally(() => (silent = null));
    return await silent;
  } catch (error) {
    if (!interactive) throw error;
    return keep(await ask({ response_type: 'token', ...hint }, true));
  }
}

export const forgetAccess = (): Promise<void> => chrome.storage.session.remove(TOKEN_KEY);

/** Google's window lists the folders of the user, and returns the ID of the chosen one. */
export async function chooseFolder(): Promise<string> {
  const answer = await ask(
    {
      response_type: 'code',
      prompt: 'consent',
      trigger_onepick: 'true',
      allow_folder_selection: 'true',
      mimetypes: 'application/vnd.google-apps.folder',
    },
    true,
  );
  const folder = answer.get('picked_file_ids')?.split(',')[0];
  if (!folder) throw new StorageError('cancelled');
  return folder;
}
