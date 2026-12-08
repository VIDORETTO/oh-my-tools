import type { CredentialProvider } from "@oh-my-tools/core";

/** Keyring service name; accounts are `github:<login>`. */
export const KEYRING_SERVICE = "oh-my-tools";
const ACCOUNT_PREFIX = "github:";

/** The slice of the OS credential vault this package uses. */
export interface KeyringStore {
  set(account: string, secret: string): void;
  delete(account: string): boolean;
  /** Every `{ account, secret }` stored under the oh-my-tools service. */
  list(): { account: string; secret: string }[];
}

export function keyringAccount(login: string): string {
  return `${ACCOUNT_PREFIX}${login}`;
}

/** OS vault (Windows Credential Manager, macOS Keychain, Secret Service) via `@napi-rs/keyring`, loaded on first use. */
export async function systemKeyring(): Promise<KeyringStore> {
  const { Entry, findCredentials } = await import("@napi-rs/keyring");
  return {
    set: (account, secret) => new Entry(KEYRING_SERVICE, account).setPassword(secret),
    delete: (account) => new Entry(KEYRING_SERVICE, account).deletePassword(),
    list: () => findCredentials(KEYRING_SERVICE).map(({ account, password }) => ({ account, secret: password })),
  };
}

/** In-memory vault for tests. */
export function memoryKeyring(): KeyringStore {
  const entries = new Map<string, string>();
  return {
    set: (account, secret) => void entries.set(account, secret),
    delete: (account) => entries.delete(account),
    list: () => [...entries].map(([account, secret]) => ({ account, secret })),
  };
}

/** GitHub entries in the vault, as `{ login, token }`. */
export function githubEntries(store: KeyringStore): { login: string; token: string }[] {
  return store
    .list()
    .filter((entry) => entry.account.startsWith(ACCOUNT_PREFIX))
    .map((entry) => ({ login: entry.account.slice(ACCOUNT_PREFIX.length), token: entry.secret }));
}

export function keyringCredentialProvider(store: KeyringStore | (() => Promise<KeyringStore>)): CredentialProvider {
  return {
    source: "keyring",
    async get() {
      try {
        const resolved = typeof store === "function" ? await store() : store;
        const entry = githubEntries(resolved)[0];
        return entry ? { token: entry.token, source: "keyring", account: entry.login } : null;
      } catch {
        return null; // vault unavailable (e.g. no Secret Service on a headless Linux)
      }
    },
  };
}
