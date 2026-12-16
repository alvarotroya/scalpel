// The demo page: a fake browser around the real popup and options page.
// The extension's own code runs unchanged in two iframes; only `chrome` is
// replaced (see stub.ts) by the small fake below.

const SAMPLES: { label: string; url: string }[] = [
  {
    label: 'Search with a date range',
    url: 'https://shop.example.com/eu/catalog/shoes?q=running%20shoes&sort=price_desc&from=2026-07-01&to=2026-09-30#reviews',
  },
  {
    label: 'Single-page app route',
    url: 'https://app.example.com/#/projects/42/issues?status=open&assignee=me',
  },
  {
    label: 'Tokens and nested URLs',
    url:
      'https://api.example.com:8443/v2/auth/callback?token=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiI0MiIsIm5hbWUiOiJBZGEifQ.c2lnbmF0dXJl' +
      '&state=eyJyZXR1cm4iOiIvZGFzaGJvYXJkIn0&next=https%3A%2F%2Fapp.example.com%2Fdash%3Ftab%3Dspend',
  },
  {
    label: 'Tracking parameters',
    url: 'https://news.example.org/2026/12/16/story-title?utm_source=newsletter&utm_medium=email&utm_campaign=winter&fbclid=abc123&debug',
  },
];

type Callback<T = void> = (value: T) => void;
type Listener = (changes: Record<string, { newValue?: unknown }>, area: string) => void;

export interface DemoBrowser {
  chromeStub(): unknown;
}

function byId<T extends HTMLElement = HTMLElement>(id: string): T {
  const node = document.getElementById(id);
  if (!node) throw new Error(`#${id} is missing`);
  return node as T;
}

let tabUrl = SAMPLES[0]?.url ?? 'https://example.com/';
const stored: Record<string, unknown> = {};
const listeners = new Set<Listener>();

function log(text: string): void {
  const li = document.createElement('li');
  li.textContent = text;
  byId('log').append(li);
  li.scrollIntoView({ block: 'nearest' });
}

function showTab(): void {
  byId('omnibox').textContent = tabUrl;
}

const browser: DemoBrowser = {
  chromeStub() {
    const storageArea = {
      get(key: string, cb: Callback<Record<string, unknown>>) {
        cb({ [key]: stored[key] });
      },
      set(items: Record<string, unknown>, cb: Callback) {
        const changes: Record<string, { newValue?: unknown }> = {};
        for (const [k, v] of Object.entries(items)) {
          stored[k] = v;
          changes[k] = { newValue: v };
        }
        log(`storage.set ${Object.keys(items).join(', ')}`);
        cb();
        for (const l of listeners) l(changes, 'sync');
      },
      remove(key: string, cb: Callback) {
        delete stored[key];
        cb();
      },
    };
    return {
      runtime: {
        lastError: undefined,
        openOptionsPage() {
          log('runtime.openOptionsPage');
          openOptions();
        },
      },
      commands: {
        getAll(cb: Callback<{ name: string; shortcut: string }[]>) {
          cb([{ name: '_execute_action', shortcut: 'Ctrl+Shift+U' }]);
        },
      },
      storage: {
        sync: storageArea,
        onChanged: {
          addListener: (l: Listener) => listeners.add(l),
          removeListener: (l: Listener) => listeners.delete(l),
        },
      },
      tabs: {
        query(_query: unknown, cb: Callback<{ id: number; url: string }[]>) {
          cb([{ id: 1, url: tabUrl }]);
        },
        update(_id: number, { url }: { url: string }, cb: Callback) {
          tabUrl = url;
          showTab();
          log(`tabs.update ${url}`);
          cb();
        },
        create({ url }: { url: string }) {
          log(`tabs.create ${url}`);
        },
      },
    };
  },
};
(window as Window & { scalpelDemo?: DemoBrowser }).scalpelDemo = browser;

/** Opens the popup the way the toolbar button does: a fresh page on the current tab. */
function openPopup(): void {
  const frame = byId<HTMLIFrameElement>('popup-frame');
  frame.src = '../entrypoints/popup/index.html';
  frame.addEventListener(
    'load',
    () => {
      const doc = frame.contentDocument;
      const app = doc?.getElementById('app');
      if (!doc || !app) return;
      // A browser sizes a popup to its document, up to 800 x 600; the resize
      // grip sets the document's size (html.sized).
      const fit = () => {
        frame.style.height = `${Math.min(600, doc.body.offsetHeight)}px`;
        frame.style.width = doc.documentElement.classList.contains('sized') ? `${doc.body.offsetWidth}px` : '';
      };
      const observer = new ResizeObserver(fit);
      observer.observe(app);
      observer.observe(doc.body);
      fit();
    },
    { once: true },
  );
}

function openOptions(): void {
  byId('options').hidden = false;
  byId<HTMLIFrameElement>('options-frame').src = '../entrypoints/options/index.html';
}

function renderSamples(): void {
  const list = byId('samples');
  for (const sample of SAMPLES) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = sample.label;
    b.setAttribute('aria-pressed', String(sample.url === tabUrl));
    b.addEventListener('click', () => {
      tabUrl = sample.url;
      for (const other of list.querySelectorAll('button')) other.setAttribute('aria-pressed', String(other === b));
      showTab();
      log(`opened ${sample.url}`);
      openPopup();
    });
    list.append(b);
  }
}

byId('reopen').addEventListener('click', openPopup);
byId('close-options').addEventListener('click', () => {
  byId('options').hidden = true;
});
byId('omnibox-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const input = byId<HTMLInputElement>('omnibox-input');
  try {
    tabUrl = new URL(input.value.trim()).href;
  } catch {
    return;
  }
  input.value = '';
  showTab();
  log(`opened ${tabUrl}`);
  openPopup();
});
// `?media=store` or `?media=social` lays the page out for `pnpm media`;
// `?sample=N` opens the Nth sample.
const params = new URLSearchParams(location.search);
const media = params.get('media');
if (media) document.body.dataset.media = media;
const picked = SAMPLES[Number(params.get('sample'))];
if (picked) tabUrl = picked.url;

renderSamples();
showTab();
openPopup();
