/**
 * Save codes: progress and the current run under a short code on the server, to carry on in another
 * browser. Once a browser has a code, it keeps it up to date by itself.
 */

import { ApiError } from "../api/client";
import type { PlayerApi } from "../api/player";
import { browserStore, mergeProfile, parseProfile, type KeyValueStore, type Profile } from "./profile";
import { loadSavedRun, parseSavedRun, storeSavedRun, type SavedRun } from "./savedRun";

export const CODE_KEY = "gold-miner-roguelite:code";
const CODE_LENGTH = 8;

/** Strip what people type around a code: spaces, dashes, lower case. Null if it can't be a code. */
export function tidyCode(typed: string): string | null {
  const code = typed.toUpperCase().replace(/[^0-9A-Z]/g, "");
  return code.length === CODE_LENGTH ? code : null;
}

/** "BCDF-2345" */
export const showCode = (code: string): string => `${code.slice(0, 4)}-${code.slice(4)}`;

export function loadCode(store: KeyValueStore | null = browserStore()): string | null {
  try {
    return tidyCode(store?.getItem(CODE_KEY) ?? "");
  } catch {
    return null;
  }
}

export function storeCode(code: string | null, store: KeyValueStore | null = browserStore()): void {
  try {
    if (code) store?.setItem(CODE_KEY, code);
    else store?.removeItem(CODE_KEY);
  } catch {
    // Storage is blocked: the code still works, this browser just won't remember it.
  }
}

/** The run to go on with: the one played last. */
export function newerRun(a: SavedRun | null, b: SavedRun | null): SavedRun | null {
  if (!a || !b) return a ?? b;
  return b.saved_at > a.saved_at ? b : a;
}

export class SaveCodes {
  /** Saves go out one after another. */
  private queue: Promise<unknown> = Promise.resolve();

  constructor(
    private readonly api: PlayerApi,
    private readonly profile: Profile,
    private readonly onChange: () => void,
    private readonly store: KeyValueStore | null = browserStore(),
  ) {}

  get code(): string | null {
    return loadCode(this.store);
  }

  /**
   * Save under this browser's code, getting one first if it has none. Another browser may have saved
   * under the same code in the meantime, so what's there is merged in rather than overwritten.
   */
  save(): Promise<string> {
    return this.inTurn(async () => {
      const { code } = this;
      if (code) {
        try {
          const theirs = await this.api.load(code);
          if (this.code !== code) return code; // progress was erased while this waited: don't bring it back
          this.adopt(parseProfile(theirs.profile));
          const mine = loadSavedRun(this.store); // none: this run just ended, so the code shouldn't bring it back
          await this.api.update(code, this.contents(mine && newerRun(mine, parseSavedRun(theirs.run))));
          return code;
        } catch (e) {
          if (!(e instanceof ApiError && e.status === 404)) throw e; // the code is gone: get a new one
        }
      }
      const fresh = await this.api.create(this.contents(loadSavedRun(this.store)));
      storeCode(fresh, this.store);
      return fresh;
    });
  }

  /** Keep the code up to date in the background, if there is one. It's fine if that fails: the next one catches up. */
  refresh(): void {
    if (this.code) void this.save().catch(() => {});
  }

  /** Fetch what another browser saved under this one's code. If that fails, this browser goes on with what it has. */
  async catchUp(): Promise<void> {
    if (this.code) await this.load(this.code).catch(() => {});
  }

  /** Bring progress and the run from a code into this browser, which uses that code from now on. */
  load(code: string): Promise<void> {
    return this.inTurn(async () => {
      const save = await this.api.load(code);
      this.adopt(parseProfile(save.profile));
      storeSavedRun(newerRun(loadSavedRun(this.store), parseSavedRun(save.run)), this.store);
      storeCode(code, this.store);
    });
  }

  private adopt(theirs: Profile): void {
    Object.assign(this.profile, mergeProfile(this.profile, theirs));
    this.onChange();
  }

  private contents(run: SavedRun | null) {
    const { settings: _settings, ...profile } = this.profile; // volume and such belong to the device
    return { profile, run };
  }

  private inTurn<T>(work: () => Promise<T>): Promise<T> {
    const next = this.queue.then(work, work);
    this.queue = next.catch(() => {});
    return next;
  }
}
