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
  /** Whether the pass can only be renewed by asking her. */
  readonly mustAsk: boolean;
  /** When it last went to Google to renew the pass without asking her. */
  readonly renewedAt: number;
}

const isSavedSignIn = hasShape<SavedSignIn>({
  token: isString,
  expiresAt: isNumber,
  email: orNull(isString),
  mustAsk: isBoolean,
  renewedAt: isNumber,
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
/** If renewing the pass doesn't work, leaves it a while. Trying at once could go round for ever. */
const RENEW_AFTER_MS = 10 * 60_000;
/** Longer than this and the sign-in page would be no use either. */
const REACH_WITHIN_MS = 5_000;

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
    return (
      saved !== null &&
      saved.email !== null &&
      !saved.mustAsk &&
      !this.getToken() &&
      Date.now() - saved.renewedAt > RENEW_AFTER_MS
    );
  }

  /** Whether Google answers right now, whatever this device says about being online. */
  readonly canReach = canReachGoogle;

  /** Leaves for Google's sign-in page. Stays, and returns false, if Google can't be reached. */
  async begin(): Promise<boolean> {
    // An app on the home screen has no back button, so it must never leave for a page that won't load.
    if (!(await canReachGoogle())) return false;
    this.leave(this.getEmail() ? {} : { prompt: 'select_account' });
    return true;
  }

  /** Goes to Google and straight back for a new pass, if `mayLeave` still says so at the last moment. */
  async renewQuietly(mayLeave: () => boolean): Promise<void> {
    if (!this.canRenewQuietly() || !(await canReachGoogle()) || !mayLeave()) return;
    this.change({ renewedAt: Date.now() });
    this.leave({ prompt: 'none' });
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
    // Takes this page's place, so that Back can't return to it as it was before.
    window.location.replace(`${SIGN_IN_PAGE}?${query}`);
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
      const renewedAt = this.load()?.renewedAt ?? 0;
      this.save({ token, expiresAt: Date.now() + seconds * 1000, email, mustAsk: false, renewedAt });
    } else this.change({ token: '', mustAsk: true });
  }

  setEmail(email: string): void {
    this.change({ email });
  }

  /** Drops a pass that Google no longer accepts. She stays connected. */
  dropToken(): void {
    this.change({ token: '' });
  }

  /** Drops a pass for the wrong account, which only she can put right. */
  refuseAccount(): void {
    this.change({ token: '', mustAsk: true });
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

  private change(changes: Partial<SavedSignIn>): void {
    const saved = this.load();
    if (saved) this.save({ ...saved, ...changes });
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
    await fetch('https://accounts.google.com/gsi/client', {
      mode: 'no-cors',
      cache: 'no-store',
      signal: AbortSignal.timeout(REACH_WITHIN_MS),
    });
    return true;
  } catch {
    return false;
  }
}
