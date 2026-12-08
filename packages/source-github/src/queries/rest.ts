/**
 * REST routes used by the GitHub source (spike S1, ADR-004). All are GET;
 * the read-only guard refuses anything else.
 */

/** L2: full tree of a commit or tree OID. Send the stored ETag in `If-None-Match`; 304 means unchanged. */
export const TREE_ROUTE = "GET /repos/{owner}/{repo}/git/trees/{tree_sha}" as const;
export const TREE_PARAMS = { recursive: "1" } as const;

/** Fork policy: `ahead_by` of the fork against its parent's default branch, cached by `head_oid`. */
export const COMPARE_ROUTE = "GET /repos/{owner}/{repo}/compare/{basehead}" as const;

/** `basehead` for a fork compared with its parent: `<parentOwner>:<parentBranch>...<forkBranch>`. */
export function forkBasehead(parentOwner: string, parentBranch: string, forkBranch: string): string {
  return `${parentOwner}:${parentBranch}...${forkBranch}`;
}
