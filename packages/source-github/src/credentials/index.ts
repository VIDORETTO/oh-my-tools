import type { Credential, CredentialProvider } from "@oh-my-tools/core";

export { ghCredentialProvider, type ExecFn } from "./gh.ts";
export {
  KEYRING_SERVICE,
  githubEntries,
  keyringAccount,
  keyringCredentialProvider,
  memoryKeyring,
  systemKeyring,
  type KeyringStore,
} from "./keyring.ts";

/** Returns the first credential found, in provider order (gh, then keyring). */
export async function resolveCredential(providers: readonly CredentialProvider[]): Promise<Credential | null> {
  for (const provider of providers) {
    const credential = await provider.get();
    if (credential) return credential;
  }
  return null;
}

/** Scopes that grant more than reading. Only `read:*` and `user:email` count as read-only. */
export function writeScopes(scopes: readonly string[]): string[] {
  return scopes.filter((scope) => !scope.startsWith("read:") && scope !== "user:email");
}
