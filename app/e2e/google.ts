import { createHash } from 'node:crypto';
import type { Page, Route } from '@playwright/test';
import type { Plan } from '../src/domain/types';
import { DRIVE_SCOPE } from '../src/sync/googleProject';

interface PretendFile {
  readonly id: string;
  readonly name: string;
  readonly appProperties: Record<string, string>;
  readonly owner: string;
  content: string | Buffer;
  modifiedTime: string;
  trashed: boolean;
}

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': '*',
  'Access-Control-Allow-Methods': '*',
};
const METHODS_THAT_WRITE = ['POST', 'PATCH'];

/** A pretend Google, with a sign-in page and one Drive. Several pages can share it, like her devices. */
export class PretendGoogle {
  readonly files: PretendFile[] = [];
  /** Who signs in next. */
  email = 'planner@example.com';
  isReachable = true;
  /** Whether Google will hand out a new pass without asking her. */
  renewsQuietly = true;
  signIns = 0;
  quietRenewals = 0;

  /** Answers everything this page asks of Google. Nothing reaches the internet. */
  async connect(page: Page) {
    await page.route(
      ({ hostname }) => hostname !== '127.0.0.1',
      (route) => (this.isReachable ? this.answer(route) : route.abort()),
    );
  }

  /** The plan or backup files of one kind that haven't been put in the bin. */
  find = (
    mark: 'cadencePlan' | 'cadenceBackup' | 'cadenceKeptBackup',
    kind: 'demo' | 'real',
  ): PretendFile[] => this.files.filter((file) => !file.trashed && file.appProperties[mark] === kind);

  planIn(kind: 'demo' | 'real'): Plan {
    const [file] = this.find('cadencePlan', kind);
    if (!file) throw new Error(`There is no ${kind} plan in Drive`);
    return JSON.parse(String(file.content)).plan;
  }

  add(details: Pick<PretendFile, 'name' | 'appProperties' | 'content'>, owner = this.email): PretendFile {
    const file = {
      ...details,
      id: `file${this.files.length + 1}`,
      owner,
      trashed: false,
      modifiedTime: '2027-02-10T00:00:00Z',
    };
    this.files.push(file);
    return file;
  }

  private answer(route: Route) {
    const url = new URL(route.request().url());
    if (url.pathname === '/o/oauth2/v2/auth') return this.signIn(route, url.searchParams);
    if (url.hostname === 'www.googleapis.com') return this.drive(route, url);
    return route.fulfill({ status: 200, body: '' });
  }

  private signIn(route: Route, query: URLSearchParams) {
    const isQuiet = query.get('prompt') === 'none';
    if (isQuiet) this.quietRenewals++;
    else this.signIns++;
    const state = query.get('state') ?? '';
    const answer: Record<string, string> =
      isQuiet && !this.renewsQuietly
        ? { error: 'interaction_required', state }
        : { access_token: `pass for ${this.email}`, expires_in: '3600', scope: DRIVE_SCOPE, state };
    const address = `${query.get('redirect_uri')}#${new URLSearchParams(answer)}`;
    return route.fulfill({
      contentType: 'text/html',
      body: `<script>location.replace(${JSON.stringify(address)})</script>`,
    });
  }

  private drive(route: Route, url: URL) {
    const request = route.request();
    const method = request.method();
    const reply = (body: unknown, status = 200) =>
      route.fulfill({
        status,
        headers: CORS,
        contentType: 'application/json',
        body: typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body),
      });
    if (method === 'OPTIONS') return reply('', 204);
    const user = request.headers().authorization?.replace('Bearer pass for ', '') ?? '';
    if (url.pathname.endsWith('/about')) return reply({ user: { emailAddress: user } });

    const id = url.pathname.split('/files/')[1];
    const body = request.postDataBuffer() ?? Buffer.from('');
    if (!id && method === 'POST') return reply(this.details(this.create(body)));
    if (!id) {
      const query = url.searchParams.get('q') ?? '';
      const found = this.files.filter(
        (file) =>
          !file.trashed &&
          (!query.includes("'me' in owners") || file.owner === user) &&
          Object.entries(file.appProperties).some(([key, value]) =>
            query.includes(`key='${key}' and value='${value}'`),
          ),
      );
      return reply({ files: found.map((file) => this.details(file)) });
    }

    const file = this.files.find((candidate) => candidate.id === id);
    if (!file) return reply({ error: { message: 'File not found' } }, 404);
    if (METHODS_THAT_WRITE.includes(method)) {
      if (file.owner !== user) return reply({ error: { message: 'You may only view this' } }, 403);
      if (url.pathname.startsWith('/upload/')) file.content = body;
      else file.trashed = true;
    }
    return reply(url.searchParams.get('alt') === 'media' ? file.content : this.details(file));
  }

  private create(body: Buffer): PretendFile {
    // Read as one character for each byte, so that compressed contents come through whole.
    const text = body.toString('latin1');
    if (text.startsWith('{')) return this.add({ ...JSON.parse(body.toString()), content: '' });
    const [, details = '', content = ''] = text
      .split(/(?:\r\n)?--[\w-]{36}(?:\r\n|--)/)
      .map((part) => part.slice(part.indexOf('\r\n\r\n') + 4));
    return this.add({
      ...JSON.parse(Buffer.from(details, 'latin1').toString()),
      content: Buffer.from(content, 'latin1'),
    });
  }

  private details = ({ id, content, trashed, modifiedTime, appProperties, owner }: PretendFile) => ({
    id,
    md5Checksum: createHash('md5').update(content).digest('hex'),
    trashed,
    createdTime: '2027-02-10T00:00:00Z',
    modifiedTime,
    appProperties,
    owners: [{ displayName: owner.split('@')[0] }],
  });
}
