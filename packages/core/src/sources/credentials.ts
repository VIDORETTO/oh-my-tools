/**
 * A secret that lets a source read the user's data. The token is held in memory only:
 * it must never be written to configuration, logs or output.
 */
export interface Credential {
  token: string;
  /** Where the credential came from, e.g. `gh` or `keyring`. */
  source: string;
  /** Account the credential belongs to, when known without a network call. */
  account?: string;
}

/** Yields a credential or `null` when this provider has none. Never throws for "not configured". */
export interface CredentialProvider {
  readonly source: string;
  get(): Promise<Credential | null>;
}
