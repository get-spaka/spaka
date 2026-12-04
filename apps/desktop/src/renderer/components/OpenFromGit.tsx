// Open from a git repository (Q730, Q731), from the sidebar below Open a
// folder…: the repository's address, and, without git on this computer, the
// GitHub connection or an access token and who the maker is (Q722). The
// website or app goes into the projects folder under its name, keeps its
// identifier, and opens with its Git sync connected. A repository without a
// Spaka project is refused, and so is a project already on this computer,
// saying where.
import { Loader2 } from "lucide-react";
import { type FormEvent, useEffect, useState } from "react";
import type { GitSyncRequest } from "../../shared/ipc";
import { spaka } from "../lib/bridge";
import { messageOf } from "../lib/errors";
import { t } from "../lib/strings";
import { cn } from "../lib/utils";
import { Button } from "./ui/button";

const g = t.site.gitSync;
const o = g.open;
const field =
  "min-w-0 flex-1 rounded-md border border-input bg-card px-2 py-1.5 text-[13px] outline-none focus:border-ring disabled:opacity-60";

export function OpenFromGit({ onClose }: { onClose: () => void }) {
  const [can, setCan] = useState<{ git?: string; github?: string; folder: string }>();
  const [url, setUrl] = useState("");
  const [token, setToken] = useState("");
  const [tokenInstead, setTokenInstead] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  useEffect(() => {
    void spaka.invoke("git-sync:opening").then(setCan);
  }, []);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && !busy && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, busy]);

  // Without git on this computer, Spaka's own works over HTTPS (Q722).
  const own = !!can && !can.git;
  const onGitHub = /^https:\/\/github\.com\//i.test(url.trim());
  const withGitHub = own && onGitHub && !!can?.github && !tokenInstead;
  const request = (): GitSyncRequest => ({
    url: url.trim(),
    ...(withGitHub ? { github: true } : {}),
    ...(own && !withGitHub && token.trim() ? { token: token.trim() } : {}),
    ...(own && name.trim() && email.trim() ? { maker: { name: name.trim(), email: email.trim() } } : {}),
  });
  const open = (event: FormEvent) => {
    event.preventDefault();
    if (!url.trim() || busy) return;
    setBusy(true);
    setError(undefined);
    spaka.invoke("git-sync:open", request()).then(onClose, (e) => {
      setError(messageOf(e));
      setBusy(false);
    });
  };

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: a click outside is for the pointer; Escape and Cancel do the same from the keyboard
    <div
      className="no-drag absolute inset-0 z-30 flex items-center justify-center bg-scrim p-6"
      data-testid="open-from-git-backdrop"
      onMouseDown={(event) => event.target === event.currentTarget && !busy && onClose()}
    >
      <form
        role="dialog"
        aria-modal="true"
        aria-label={o.title}
        data-testid="open-from-git"
        onSubmit={open}
        className="flex w-full max-w-[460px] flex-col gap-3 rounded-xl border bg-popover p-5 text-[13px] text-popover-foreground shadow-[0_24px_60px_rgba(0,0,0,0.3)]"
      >
        <h2 className="text-[14px] font-semibold">{o.title}</h2>
        <input
          // biome-ignore lint/a11y/noAutofocus: the dialog is for this one field
          autoFocus
          aria-label={g.address}
          data-testid="open-from-git-url"
          value={url}
          spellCheck={false}
          placeholder={own ? g.addressPlaceholderHttps : g.addressPlaceholder}
          disabled={busy}
          onChange={(e) => {
            setUrl(e.target.value);
            setError(undefined);
          }}
          className={cn(field, "font-mono text-[12px]")}
        />
        {can && <p className="text-[12px] text-muted-foreground">{o.where(can.folder)}</p>}
        {own && (
          <div className="flex flex-col gap-2">
            <p className="text-[11px] text-muted-foreground">{g.noGit}</p>
            {withGitHub ? (
              <p className="flex items-center justify-between gap-2 text-[12px]">
                {g.usingGitHub(can?.github ?? "")}
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-6 px-1.5 text-[12px]"
                  tip={g.tokenInsteadTip}
                  onClick={() => setTokenInstead(true)}
                >
                  {g.tokenInstead}
                </Button>
              </p>
            ) : (
              <>
                <input
                  type="password"
                  aria-label={g.token}
                  placeholder={g.token}
                  data-testid="open-from-git-token"
                  value={token}
                  disabled={busy}
                  onChange={(e) => setToken(e.target.value)}
                  className={field}
                />
                <p className="text-[11px] text-muted-foreground">{g.tokenDetail}</p>
              </>
            )}
            <div className="flex gap-2">
              <input
                aria-label={g.name}
                placeholder={g.name}
                value={name}
                disabled={busy}
                onChange={(e) => setName(e.target.value)}
                className={field}
              />
              <input
                aria-label={g.email}
                placeholder={g.email}
                value={email}
                disabled={busy}
                onChange={(e) => setEmail(e.target.value)}
                className={field}
              />
            </div>
            <p className="text-[11px] text-muted-foreground">{g.you}</p>
          </div>
        )}
        {error && (
          <p data-testid="open-from-git-error" className="text-[12px] text-destructive">
            {error}
          </p>
        )}
        <div className="flex justify-end gap-2 pt-1">
          <Button type="button" variant="outline" size="sm" tip={o.cancelTip} disabled={busy} onClick={onClose}>
            {o.cancel}
          </Button>
          <Button
            type="submit"
            size="sm"
            tip={o.openTip}
            disabled={!url.trim() || busy}
            data-testid="open-from-git-open"
          >
            {busy && <Loader2 className="animate-spin" />}
            {busy ? o.opening : o.open}
          </Button>
        </div>
      </form>
    </div>
  );
}
