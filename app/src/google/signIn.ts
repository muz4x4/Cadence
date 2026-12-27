import { hasShape, isBoolean, isNumber, isString, orNull } from '../storage/checks';

/**
 * Signs in to Google from a page with no server. Google's page takes over the window and sends her
 * back with a pass that lasts an hour: pop-ups are unreliable in an app on an iPhone's home screen.
 * Nothing here is specific to Cadence.
 */

interface SavedSignIn {
  /** Empty once the pass has been used up or refused. */
  readonly token: string;
  readonly expiresAt: number;
  /** Whose Drive this device is connected to, once Google has said. */
  readonly email: string | null;
  /** Whether Google has refused to renew the pass without asking her. */
  readonly isRefused: boolean;
}

const isSavedSignIn = hasShape<SavedSignIn>({
  token: isString,
  expiresAt: isNumber,
  email: orNull(isString),
  isRefused: isBoolean,
});

interface Options {
  readonly clientId: string;
  readonly scope: string;
  /** Where the pass is kept in this browser. */
  readonly storageKey: string;
}

const SIGN_IN_PAGE = 'https://accounts.google.com/o/oauth2/v2/auth';
/** A pass this close to its end counts as finished, so that it can't run out halfway through a save. */
const MARGIN_MS = 60_000;

export class GoogleSignIn {
  constructor(private readonly options: Options) {}

  readonly isConnected = (): boolean => this.load() !== null;
  readonly getEmail = (): string | null => this.load()?.email ?? null;

  /** The pass to send with each request, or null if she needs to sign in again. */
  readonly getToken = (): string | null => {
    const saved = this.load();
    return saved?.token && Date.now() < saved.expiresAt - MARGIN_MS ? saved.token : null;
  };

  private canRenewQuietly(): boolean {
    const saved = this.load();
    return saved !== null && saved.email !== null && !saved.isRefused && !this.getToken();
  }

  /** Leaves for Google's sign-in page. Stays, and returns false, if Google can't be reached. */
  async begin(): Promise<boolean> {
    // An app on the home screen has no back button, so it must never leave for a page that won't load.
    if (!(await canReachGoogle())) return false;
    this.leave(this.getEmail() ? {} : { prompt: 'select_account' });
    return true;
  }

  /** Goes to Google and straight back for a new pass, if `mayLeave` still says so at the last moment. */
  async renewQuietly(mayLeave: () => boolean): Promise<void> {
    if (this.canRenewQuietly() && (await canReachGoogle()) && mayLeave()) this.leave({ prompt: 'none' });
  }

  private leave(prompt: Record<string, string>): void {
    const state = crypto.randomUUID();
    sessionStorage.setItem(this.pendingKey, state);
    const email = this.getEmail();
    const query = new URLSearchParams({
      client_id: this.options.clientId,
      redirect_uri: returnAddress(),
      response_type: 'token',
      scope: this.options.scope,
      state,
      ...(email && { login_hint: email }),
      ...prompt,
    });
    window.location.assign(`${SIGN_IN_PAGE}?${query}`);
  }

  /** Picks up what Google sent back in the page's address. Call it once, before anything else runs. */
  finish(): void {
    const answer = new URLSearchParams(window.location.hash.slice(1));
    const state = answer.get('state');
    if (!state) return;
    window.history.replaceState(null, '', window.location.pathname + window.location.search);
    const expected = sessionStorage.getItem(this.pendingKey);
    sessionStorage.removeItem(this.pendingKey);
    // An answer this page didn't ask for could be someone else's account.
    if (state !== expected) return;

    const token = answer.get('access_token');
    const email = this.getEmail();
    if (token && answer.get('scope')?.split(' ').includes(this.options.scope)) {
      const seconds = Number(answer.get('expires_in')) || 3600;
      this.save({ token, expiresAt: Date.now() + seconds * 1000, email, isRefused: false });
    } else if (this.isConnected()) this.save({ token: '', expiresAt: 0, email, isRefused: true });
  }

  setEmail(email: string): void {
    const saved = this.load();
    if (saved && saved.email !== email) this.save({ ...saved, email });
  }

  /** Drops a pass that Google no longer accepts. She stays connected, and signs in again. */
  dropToken(): void {
    const saved = this.load();
    if (saved) this.save({ ...saved, token: '', expiresAt: 0 });
  }

  disconnect(): void {
    localStorage.removeItem(this.options.storageKey);
  }

  private get pendingKey(): string {
    return `${this.options.storageKey}.pending`;
  }

  private load(): SavedSignIn | null {
    try {
      const saved: unknown = JSON.parse(localStorage.getItem(this.options.storageKey) ?? 'null');
      return isSavedSignIn(saved) ? (saved as SavedSignIn) : null;
    } catch {
      return null;
    }
  }

  private save(saved: SavedSignIn): void {
    localStorage.setItem(this.options.storageKey, JSON.stringify(saved));
  }
}

/** Must match an address registered with Google exactly. */
const returnAddress = (): string =>
  window.location.origin + window.location.pathname.replace(/index\.html$/, '');

async function canReachGoogle(): Promise<boolean> {
  try {
    // The answer can't be read from here, but getting one at all is enough.
    await fetch('https://accounts.google.com/gsi/client', { mode: 'no-cors', cache: 'no-store' });
    return true;
  } catch {
    return false;
  }
}
