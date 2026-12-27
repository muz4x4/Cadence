/** Reads and writes files in Google Drive. Nothing here is specific to Cadence. */

const FILES = 'https://www.googleapis.com/drive/v3/files';
const UPLOADS = 'https://www.googleapis.com/upload/drive/v3/files';
const FOLDER = 'application/vnd.google-apps.folder';
const FIELDS = 'id,md5Checksum,trashed,createdTime,modifiedTime,appProperties,owners(displayName)';
const GIVE_UP_AFTER_MS = 60_000;

/** Labels that only this app can see. They say what a file is, whatever she renames it to. */
export type Marks = Readonly<Record<string, string>>;

export interface DriveFile {
  readonly id: string;
  /**
   * A fingerprint of the contents. Folders have none. Drive's own version number is no use for spotting
   * changes, as it also goes up for Drive's own work on a file, seconds after it was saved.
   */
  readonly md5Checksum?: string;
  readonly trashed: boolean;
  readonly createdTime: string;
  readonly modifiedTime: string;
  readonly appProperties?: Marks;
  readonly owners?: readonly { readonly displayName: string }[];
}

export interface Revision {
  readonly id: string;
  readonly md5Checksum: string;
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

  read = (id: string): Promise<Blob> => this.request('GET', `${FILES}/${id}?alt=media`);

  /** Every version of a file's contents that Drive has kept, oldest first. */
  async listRevisions(id: string): Promise<Revision[]> {
    const query = 'fields=revisions(id,md5Checksum)&pageSize=1000';
    return (await this.json<{ revisions: Revision[] }>('GET', `${FILES}/${id}/revisions?${query}`)).revisions;
  }

  readRevision = (id: string, revisionId: string): Promise<Blob> =>
    this.request('GET', `${FILES}/${id}/revisions/${revisionId}?alt=media`);

  createFolder(name: string, marks: Marks): Promise<DriveFile> {
    const details = JSON.stringify({ name, mimeType: FOLDER, appProperties: marks });
    return this.json('POST', `${FILES}?fields=${FIELDS}`, details, 'application/json');
  }

  create(name: string, marks: Marks, content: Blob, folderId?: string): Promise<DriveFile> {
    const details = JSON.stringify({
      name,
      mimeType: content.type,
      appProperties: marks,
      ...(folderId && { parents: [folderId] }),
    });
    const boundary = crypto.randomUUID();
    const part = (type: string) => `--${boundary}\r\nContent-Type: ${type}\r\n\r\n`;
    const parts = [
      `${part('application/json; charset=UTF-8')}${details}\r\n`,
      part(content.type),
      content,
      `\r\n--${boundary}--`,
    ];
    return this.json(
      'POST',
      `${UPLOADS}?uploadType=multipart&fields=${FIELDS}`,
      new Blob(parts),
      `multipart/related; boundary=${boundary}`,
    );
  }

  replace = (id: string, content: Blob): Promise<DriveFile> =>
    this.json('PATCH', `${UPLOADS}/${id}?uploadType=media&fields=${FIELDS}`, content, content.type);

  /** Moves a file to Drive's bin, where it can be found for 30 days. */
  async bin(id: string): Promise<void> {
    await this.request('PATCH', `${FILES}/${id}?fields=id`, '{"trashed":true}', 'application/json');
  }

  private async json<T>(method: string, url: string, body?: string | Blob, type?: string): Promise<T> {
    const answer = await this.request(method, url, body, type);
    return JSON.parse(await answer.text());
  }

  /** Returns what Drive answered. A connection lost partway through counts as being offline. */
  private async request(method: string, url: string, body?: string | Blob, type?: string): Promise<Blob> {
    const token = this.signIn.getToken();
    if (!token) throw new DriveError('signed out');
    const [status, answer] = await send(url, {
      method,
      cache: 'no-store',
      signal: AbortSignal.timeout(GIVE_UP_AFTER_MS),
      headers: { Authorization: `Bearer ${token}`, ...(type && { 'Content-Type': type }) },
      // As plain bytes: Safari's engine doesn't show the tests what is in a Blob.
      ...(body !== undefined && { body: body instanceof Blob ? await body.arrayBuffer() : body }),
    });
    if (status >= 200 && status < 300) return answer;
    if (status === 401) {
      this.signIn.dropToken();
      throw new DriveError('signed out');
    }
    if (status === 404) throw new DriveError('missing');
    throw new DriveError('failed', reasonIn(await answer.text()) ?? `error ${status}`);
  }
}

async function send(url: string, options: RequestInit): Promise<[status: number, answer: Blob]> {
  try {
    const response = await fetch(url, options);
    return [response.status, await response.blob()];
  } catch {
    throw new DriveError('offline');
  }
}

function reasonIn(answer: string): string | null {
  try {
    return String(JSON.parse(answer).error.message);
  } catch {
    return null;
  }
}
