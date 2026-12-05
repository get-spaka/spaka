// Which git a project's Git sync works with (Q722): the maker's when this
// computer has one, else isomorphic-git, which reaches no SSH address.
import { type GitEngine, GitSyncError, isSshAddress } from "./engine";
import { type HttpAuth, IsoGit } from "./iso-git";
import { type FoundGit, findGit, SystemGit } from "./system-git";

export type EngineOptions = {
  /** The local repository, in Spaka's data (Q723). */
  gitDir: string;
  /** The project folder. */
  workTree: string;
  /** The repository's address. */
  url: string;
  /** For isomorphic-git: the access token, or the GitHub connection's. */
  auth?: HttpAuth;
  /** The maker's git, found once by the caller; null for none. Looked for when left out. */
  git?: FoundGit | null;
};

export function openEngine(options: EngineOptions): GitEngine {
  const found = options.git === undefined ? findGit() : (options.git ?? undefined);
  if (found) return new SystemGit(found, options.gitDir, options.workTree, options.url);
  if (isSshAddress(options.url))
    throw new GitSyncError(
      "ssh-without-git",
      "This is an SSH address, and there's no git on this computer. Install git, or give the repository's https:// address.",
    );
  return new IsoGit(options.gitDir, options.workTree, options.url, options.auth);
}
