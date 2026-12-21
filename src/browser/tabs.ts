// The tab the popup works on, and navigating it.

/**
 * Calls back with the tab the popup works on: the active tab. The end-to-end
 * build (VITE_E2E=1, which also adds the `tabs` permission) accepts
 * `popup.html?tabId=N`, so a test can open the popup as an ordinary tab and
 * point it at another one. `chrome.runtime.lastError` is still readable inside
 * the callback.
 */
export function withTargetTab(callback: (tab: chrome.tabs.Tab | undefined) => void): void {
  if (import.meta.env.VITE_E2E === '1') {
    const override = Number(new URLSearchParams(location.search).get('tabId'));
    if (Number.isInteger(override) && override > 0) {
      chrome.tabs.get(override, (tab) => callback(chrome.runtime.lastError ? undefined : tab));
      return;
    }
  }
  chrome.tabs.query({ active: true, currentWindow: true }, ([tab]) => callback(tab));
}

/**
 * Navigates tab `tabId` (the one read at load, not whatever is active now) to
 * `url`; `onError` runs when that is refused, `onDone` when it is accepted.
 */
export function navigateTab(
  tabId: number | undefined,
  url: string,
  onError: () => void,
  onDone: () => void = () => {},
): void {
  if (tabId === undefined) {
    onError();
    return;
  }
  chrome.tabs.update(tabId, { url }, () => {
    if (chrome.runtime.lastError) onError();
    else onDone();
  });
}

/**
 * Calls back with each URL the target tab moves to while the popup is open,
 * a server redirect included. The browser leaves the URL out where the
 * extension may not read it (activeTab after a move to another origin); those
 * updates are skipped.
 */
export function onTargetTabUrl(callback: (url: string) => void): void {
  withTargetTab((tab) => {
    const id = tab?.id;
    if (id === undefined) return;
    chrome.tabs.onUpdated.addListener((updated, info) => {
      if (updated === id && info.url) callback(info.url);
    });
  });
}

export function openOptionsPage(): boolean {
  if (!chrome.runtime?.openOptionsPage) return false;
  chrome.runtime.openOptionsPage();
  return true;
}
