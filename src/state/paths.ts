/** In-app addresses and checks of addresses that come from the API. */

/** Address of a guardrail, in a catalog version when one is known. */
export function guardrailPath(gid: string, version: string | null = null): string {
  const path = `/guardrails/${encodeURIComponent(gid)}`;
  return version === null ? path : `${path}?version=${encodeURIComponent(version)}`;
}

/** Address of a repository from its `owner/name`. */
export function repoPath(fullName: string): string {
  return `/repos/${fullName.split("/").map(encodeURIComponent).join("/")}`;
}

/** The address when it is an https link, and null for anything a browser could execute. */
export function httpsUrl(url: string | null | undefined): string | null {
  return url?.startsWith("https://") === true ? url : null;
}
