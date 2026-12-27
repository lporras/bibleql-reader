import path from "node:path";
import fs from "node:fs";
import { expect, type Page } from "@playwright/test";

/**
 * A recorded `window.__TAURI_INTERNALS__.invoke` call. The Tauri shell
 * injects that object into the webview; under this suite the app runs in
 * a plain Chromium page, so the stub below stands in for it.
 */
export interface TauriCall {
  cmd: string;
  args: Record<string, unknown>;
}

declare global {
  interface Window {
    __TAURI_CALLS__: TauriCall[];
  }
}

/**
 * Installs a stub Tauri runtime before any app code runs.
 *
 * Under Electron these specs launched the real packaged binary, so the
 * shell was genuinely there. A browser has no shell, and every Tauri API
 * the app uses bottoms out in `window.__TAURI_INTERNALS__.invoke` (the
 * opener, dialog and fs plugins) or in
 * `window.__TAURI_OS_PLUGIN_INTERNALS__` (the os plugin's sync
 * `platform()`). Without these the app throws on boot.
 *
 * Recording the calls is the point, not just silencing them: it turns
 * "did this open in the system browser rather than navigating the app"
 * into a direct assertion on the command and URL handed to the shell —
 * the same thing the old suite got by stubbing `shell.openExternal` in
 * Electron's main process.
 *
 * `responses` answers commands by name (e.g. the offline_* commands of
 * src-tauri/src/offline.rs); anything not listed resolves to null.
 */
async function installTauriStub(page: Page, responses: TauriResponses = {}): Promise<void> {
  await page.addInitScript((responses: TauriResponses) => {
    window.__TAURI_CALLS__ = [];

    // The os plugin reads these synchronously as plain properties.
    // "linux" keeps the non-macOS layout (a normal OS title bar), which
    // is what a browser page should look like.
    (window as unknown as { __TAURI_OS_PLUGIN_INTERNALS__: unknown }).__TAURI_OS_PLUGIN_INTERNALS__ = {
      platform: (responses.__platform as string | undefined) ?? "linux",
      eol: "\n",
      version: "0.0.0",
      family: "unix",
      arch: "x86_64",
      exe_extension: ""
    };

    (window as unknown as { __TAURI_INTERNALS__: unknown }).__TAURI_INTERNALS__ = {
      invoke: async (cmd: string, args: Record<string, unknown> = {}) => {
        window.__TAURI_CALLS__.push({ cmd, args });
        // `plugin:dialog|save` returning null reads as "user cancelled",
        // which keeps the export flow from trying to write a file — unless
        // a spec answers it with a path, to inspect the bytes `write_file` gets.
        return cmd in responses ? responses[cmd] : null;
      },
      transformCallback: (cb: unknown) => cb,
      unregisterCallback: () => {},
      convertFileSrc: (p: string) => p
    };
  }, responses);
}

/** Canned results for Tauri commands, keyed by command name. */
export type TauriResponses = Record<string, unknown>;

interface BibleQLFixture {
  introductions: Record<string, unknown[]>;
  translations: unknown[];
  passages: Record<string, unknown>;
}

const BIBLEQL: BibleQLFixture = JSON.parse(
  fs.readFileSync(path.join(import.meta.dirname, "fixtures/bibleql.json"), "utf8")
);

/** `backgroundImages`' answer for any query: two Unsplash photos, proxied. */
export const BACKGROUND_IMAGES = JSON.parse(
  fs.readFileSync(path.join(import.meta.dirname, "fixtures/background-images.json"), "utf8")
);

/** The token the stub credential store holds unless a spec says otherwise. */
export const E2E_TOKEN = "bql_test_e2e-stored-token";
export const E2E_INSTALLATION_ID = "6f9619ff-8b86-4d11-b42d-00c04fc964ff";
/** What the mocked `registerInstallation` returns. */
export const E2E_REGISTERED_TOKEN = "bql_test_e2e-registered-token";

/** A BibleQL request as the mock saw it. */
export interface BibleQLRequest {
  query: string;
  variables: Record<string, unknown>;
  authorization: string | undefined;
}

const requestLog = new WeakMap<Page, BibleQLRequest[]>();

/** Every BibleQL request the page has made so far, in order. */
export function bibleqlRequests(page: Page): BibleQLRequest[] {
  return requestLog.get(page) ?? [];
}

/**
 * Answers every BibleQL request from `fixtures/bibleql.json` instead of the
 * live API. Specs never hit a real service (see CLAUDE.md). Installation
 * registration, `backgroundImages` and `trackImageDownload` are answered
 * too, and every request is recorded, Authorization header included, for
 * `bibleqlRequests`.
 *
 * Passages are keyed "<translation>|<reference>", matching the variables
 * usePassage sends. Anything the fixture lacks comes back as a GraphQL
 * error. It surfaces in the UI and in the failing spec, rather than quietly
 * falling through to the network.
 */
async function mockBibleQL(page: Page): Promise<void> {
  const log: BibleQLRequest[] = [];
  requestLog.set(page, log);
  await page.route("https://bibleql.org/graphql", (route) => {
    const { query, variables = {} } = route.request().postDataJSON() as {
      query: string;
      variables?: Record<string, string>;
    };
    log.push({ query, variables, authorization: route.request().headers()["authorization"] });

    if (query.includes("registerInstallation")) {
      return route.fulfill({
        json: { data: { registerInstallation: { token: E2E_REGISTERED_TOKEN, installationId: variables.id, dailyLimit: 1000 } } }
      });
    } else if (query.includes("backgroundImages")) {
      return route.fulfill({ json: { data: { backgroundImages: BACKGROUND_IMAGES } } });
    } else if (query.includes("trackImageDownload")) {
      return route.fulfill({ json: { data: { trackImageDownload: { queued: true } } } });
    } else if (query.includes("bibleIndex(")) {
      return route.fulfill({ json: { data: { bibleIndex: BIBLEQL.introductions[variables.t] ?? [] } } });
    } else if (query.includes("passage(")) {
      const passage = BIBLEQL.passages[`${variables.t}|${variables.r}`];
      if (passage) return route.fulfill({ json: { data: { passage } } });
    } else if (query.includes("translations")) {
      return route.fulfill({ json: { data: { translations: BIBLEQL.translations } } });
    } else if (query.includes("translation(")) {
      const translation = (BIBLEQL.translations as { identifier: string }[]).find((t) => t.identifier === variables.i);
      return route.fulfill({ json: { data: { translation: translation ?? null } } });
    }

    return route.fulfill({
      json: { errors: [{ message: `e2e: no BibleQL fixture for ${JSON.stringify({ query, variables })}` }] }
    });
  });
}

export interface App {
  page: Page;
}

/**
 * Opens the app in a fresh page — at its default route, or straight at
 * `hashRoute` (e.g. "#/read/JHN/3/ai"). Going straight there skips
 * RootRedirect entirely, so there's no pending navigation to race and no
 * throwaway Psalm 23 fetch before the chapter the spec actually wants.
 *
 * The Electron version of this created a throwaway `--user-data-dir` per
 * launch, because every launch on a machine otherwise shared one real
 * profile and a test's outcome depended on whatever theme/compare/
 * translation state was last left there. Playwright already gives each
 * test its own browser context — and therefore its own empty
 * `localStorage` — so that isolation now comes for free, and there is no
 * profile directory to clean up afterwards.
 */
export async function launchApp(page: Page, hashRoute = "", tauri: TauriResponses = {}): Promise<App> {
  await prepareApp(page, tauri);
  await page.goto(`/${hashRoute}`);
  await page.waitForLoadState("domcontentloaded");
  return { page };
}

/**
 * launchApp without the navigation: for a spec that must add its own
 * BibleQL route (registered later, so it sees requests first) before the
 * app makes its first request — registration included.
 */
export async function prepareApp(page: Page, tauri: TauriResponses = {}): Promise<void> {
  // The stub credential store already holds a token, as on every launch but
  // the first; installation.spec.ts overrides `get_install_token` to test
  // registration itself.
  await installTauriStub(page, {
    get_install_token: { installationId: E2E_INSTALLATION_ID, token: E2E_TOKEN },
    ...tauri
  });
  await mockBibleQL(page);
}

/** Every Tauri command the page has invoked so far, in order. */
export function tauriCalls(page: Page): Promise<TauriCall[]> {
  return page.evaluate(() => window.__TAURI_CALLS__);
}

/** Waits until a command has been invoked, then returns every call to it. */
export async function waitForTauriCalls(page: Page, cmd: string): Promise<TauriCall[]> {
  await expect
    .poll(async () => (await tauriCalls(page)).filter((call) => call.cmd === cmd).length)
    .toBeGreaterThan(0);
  return (await tauriCalls(page)).filter((call) => call.cmd === cmd);
}

/** Matches either locale's label for a button — this app ships en/es strings. */
export function labelPattern(en: string, es: string): RegExp {
  return new RegExp(`${en}|${es}`, "i");
}
