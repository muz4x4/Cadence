/**
 * Google's own window for choosing a file. Picking one there is the only way this app can open a file
 * that someone else has shared. It is the one script loaded from another site, and only when asked for.
 */

const SCRIPT = 'https://apis.google.com/js/api.js';

interface PickerOptions {
  readonly token: string;
  readonly apiKey: string;
  /** The number of the Google Cloud project, so that this app is the one given access. */
  readonly projectNumber: string;
  readonly title: string;
}

/** Shows the files shared with her, and returns the one she picks, or null if she changes her mind. */
export async function pickSharedFile(options: PickerOptions): Promise<string | null> {
  const picker = await loadPicker();
  return new Promise((resolve) => {
    const files = new picker.DocsView(picker.ViewId.DOCS)
      .setMimeTypes('application/json')
      .setOwnedByMe(false)
      .setMode(picker.DocsViewMode.LIST);
    new picker.PickerBuilder()
      .addView(files)
      .setOAuthToken(options.token)
      .setDeveloperKey(options.apiKey)
      .setAppId(options.projectNumber)
      .setTitle(options.title)
      .setCallback(({ action, docs }) => {
        if (action === picker.Action.PICKED) resolve(docs?.[0]?.id ?? null);
        if (action === picker.Action.CANCEL) resolve(null);
      })
      .build()
      .setVisible(true);
  });
}

let loading: Promise<PickerLibrary> | null = null;

function loadPicker(): Promise<PickerLibrary> {
  loading ??= new Promise<PickerLibrary>((resolve, reject) => {
    const fail = () => {
      loading = null;
      reject(new Error('Google’s file list couldn’t be opened. Are you online?'));
    };
    const script = document.createElement('script');
    script.src = SCRIPT;
    script.onerror = fail;
    script.onload = () => {
      const { gapi } = window as unknown as GoogleGlobals;
      gapi.load('picker', {
        callback: () => resolve((window as unknown as GoogleGlobals).google.picker),
        onerror: fail,
      });
    };
    document.head.append(script);
  });
  return loading;
}

/** The parts of Google's script that are used here. */
interface GoogleGlobals {
  readonly gapi: { load(name: string, handlers: { callback: () => void; onerror: () => void }): void };
  readonly google: { readonly picker: PickerLibrary };
}

interface PickerLibrary {
  readonly ViewId: { readonly DOCS: string };
  readonly DocsViewMode: { readonly LIST: string };
  readonly Action: { readonly PICKED: string; readonly CANCEL: string };
  readonly DocsView: new (viewId: string) => DocsView;
  readonly PickerBuilder: new () => PickerBuilder;
}

interface DocsView {
  setMimeTypes(types: string): DocsView;
  setOwnedByMe(isMine: boolean): DocsView;
  setMode(mode: string): DocsView;
}

interface PickerAnswer {
  readonly action: string;
  readonly docs?: readonly { readonly id: string }[];
}

interface PickerBuilder {
  addView(view: DocsView): PickerBuilder;
  setOAuthToken(token: string): PickerBuilder;
  setDeveloperKey(key: string): PickerBuilder;
  setAppId(id: string): PickerBuilder;
  setTitle(title: string): PickerBuilder;
  setCallback(callback: (answer: PickerAnswer) => void): PickerBuilder;
  build(): { setVisible(isVisible: boolean): void };
}
