/** Reads and writes files in Google Drive. Nothing here is specific to Cadence. */

const FILES = 'https://www.googleapis.com/drive/v3/files';
const UPLOADS = 'https://www.googleapis.com/upload/drive/v3/files';
const FOLDER = 'application/vnd.google-apps.folder';
const FIELDS = 'id,version,trashed,createdTime,modifiedTime,appProperties,owners(displayName)';
const GIVE_UP_AFTER_MS = 60_000;

/** Labels that only this app can see. They say what a file is, whatever she renames it to. */
export type Marks = Readonly<Record<string, string>>;

export interface DriveFile {
  readonly id: string;
  /** Goes up whenever the file changes. */
  readonly version: string;
  readonly trashed: boolean;
  readonly createdTime: string;
  readonly modifiedTime: string;
  readonly appProperties?: Marks;
  readonly owners?: readonly { readonly displayName: string }[];
}

export type DriveProblem = 'signed out' | 'offline' | 'missing' | 'failed';

export class DriveError extends Error {
  constructor(
    readonly problem: DriveProblem,
    message: string = problem,
  ) {
    super(message);
  }
}

interface SignIn {
  readonly getToken: () => string | null;
  dropToken(): void;
}

export class Drive {
  constructor(private readonly signIn: SignIn) {}

  /** Whose Drive it is. */
  async getEmail(): Promise<string> {
    const url = 'https://www.googleapis.com/drive/v3/about?fields=user(emailAddress)';
    const { user } = await this.json<{ user: { emailAddress: string } }>('GET', url);
    return user.emailAddress;
  }

  /**
   * The files this app has made in her own Drive with all of these marks, oldest first. Leaves out
   * the bin, and anything shared with her: that is someone else's to change.
   */
  async find(marks: Marks): Promise<DriveFile[]> {
    const wanted = Object.entries(marks).map(
      ([key, value]) => `appProperties has { key='${key}' and value='${value}' }`,
    );
    const query = new URLSearchParams({
      q: [...wanted, 'trashed=false', "'me' in owners"].join(' and '),
      fields: `files(${FIELDS})`,
      orderBy: 'createdTime',
      pageSize: '1000',
    });
    return (await this.json<{ files: DriveFile[] }>('GET', `${FILES}?${query}`)).files;
  }

  getFile = (id: string): Promise<DriveFile> => this.json('GET', `${FILES}/${id}?fields=${FIELDS}`);

  async read(id: string): Promise<string> {
    return (await this.request('GET', `${FILES}/${id}?alt=media`)).text();
  }

  createFolder(name: string, marks: Marks): Promise<DriveFile> {
    const details = JSON.stringify({ name, mimeType: FOLDER, appProperties: marks });
    return this.json('POST', `${FILES}?fields=${FIELDS}`, details, 'application/json');
  }

  create(name: string, marks: Marks, content: string, folderId?: string): Promise<DriveFile> {
    const details = JSON.stringify({
      name,
      mimeType: 'application/json',
      appProperties: marks,
      ...(folderId && { parents: [folderId] }),
    });
    const boundary = crypto.randomUUID();
    const part = (body: string) =>
      `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${body}\r\n`;
    return this.json(
      'POST',
      `${UPLOADS}?uploadType=multipart&fields=${FIELDS}`,
      `${part(details)}${part(content)}--${boundary}--`,
      `multipart/related; boundary=${boundary}`,
    );
  }

  replace = (id: string, content: string): Promise<DriveFile> =>
    this.json('PATCH', `${UPLOADS}/${id}?uploadType=media&fields=${FIELDS}`, content, 'application/json');

  /** Moves a file to Drive's bin, where it can be found for 30 days. */
  async bin(id: string): Promise<void> {
    await this.request('PATCH', `${FILES}/${id}?fields=id`, '{"trashed":true}', 'application/json');
  }

  private async json<T>(method: string, url: string, body?: string, type?: string): Promise<T> {
    return (await this.request(method, url, body, type)).json();
  }

  private async request(method: string, url: string, body?: string, type?: string): Promise<Response> {
    const token = this.signIn.getToken();
    if (!token) throw new DriveError('signed out');
    const response = await fetch(url, {
      method,
      cache: 'no-store',
      signal: AbortSignal.timeout(GIVE_UP_AFTER_MS),
      headers: { Authorization: `Bearer ${token}`, ...(type && { 'Content-Type': type }) },
      ...(body !== undefined && { body }),
    }).catch(() => {
      throw new DriveError('offline');
    });
    if (response.ok) return response;
    if (response.status === 401) {
      this.signIn.dropToken();
      throw new DriveError('signed out');
    }
    if (response.status === 404) throw new DriveError('missing');
    throw new DriveError('failed', await reasonFor(response));
  }
}

async function reasonFor(response: Response): Promise<string> {
  try {
    const { error } = await response.json();
    return String(error.message);
  } catch {
    return `Google Drive answered with error ${response.status}.`;
  }
}
