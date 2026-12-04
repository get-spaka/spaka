// The maker's Spaka account, at the top of the settings' sidebar, as an Apple
// Account heads macOS System Settings (Q581): the round button says who is
// signed in, and its page signs in by a link sent by e-mail (Q576), shows the
// account's websites at spaka.page, and signs out; under it, the GitHub account
// and the websites Spaka put on GitHub Pages (Q587, Q590). The agent's accounts
// stay in the Accounts category.
import { Ellipsis, Loader2, Mail, UserRound } from "lucide-react";
import { useEffect, useState } from "react";
import type { GitHubSite, SpakaAccountState, SpakaSite } from "../../shared/ipc";
import { ago } from "../components/PublishParts";
import { Button } from "../components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "../components/ui/dropdown-menu";
import { Tip } from "../components/ui/tip";
import { useGitHubAccount } from "../hooks/useMain";
import { spaka } from "../lib/bridge";
import { SPAKA_ACCOUNT } from "../lib/colors";
import { HOST_LOGOS } from "../lib/host-logos";
import { APP_ICON } from "../lib/icon";
import { t } from "../lib/strings";
import { cn } from "../lib/utils";
import { Group, inputClass, Push, Row } from "./ui";

const s = t.settings.spaka;

/** The round picture: the address's first letter once signed in. */
function Avatar({ state, large }: { state: SpakaAccountState | undefined; large?: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "flex shrink-0 items-center justify-center rounded-full font-semibold",
        SPAKA_ACCOUNT,
        large ? "size-12 text-xl" : "size-8 text-[15px]",
      )}
    >
      {state?.status === "signed-in" ? (
        state.email.charAt(0).toUpperCase()
      ) : (
        <UserRound className={large ? "size-6" : "size-4"} strokeWidth={2.25} />
      )}
    </span>
  );
}

/** The button at the top of the sidebar. */
export function SpakaAccountButton({
  state,
  current,
  onClick,
}: {
  state: SpakaAccountState | undefined;
  current: boolean;
  onClick: () => void;
}) {
  const [title, line] =
    state?.status === "signed-in"
      ? [t.settings.pages.spaka, state.email]
      : state?.status === "signing-in"
        ? [t.settings.pages.spaka, s.check]
        : [s.signIn, s.withAccount];
  return (
    <Tip text={s.tip} side="right">
      <button
        type="button"
        onClick={onClick}
        aria-current={current ? "page" : undefined}
        className={cn(
          "flex items-center gap-2.5 rounded-lg p-2 text-left hover:bg-foreground/[0.06]",
          current && "bg-foreground/[0.06]",
        )}
        data-testid="settings-account"
      >
        <Avatar state={state} />
        <span className="flex min-w-0 flex-col leading-tight">
          <span className="font-semibold">{title}</span>
          <span className="truncate text-[11px] text-muted-foreground" data-testid="settings-account-line">
            {line}
          </span>
        </span>
      </button>
    </Tip>
  );
}

/** The account's page. */
export function SpakaPage({ state }: { state: SpakaAccountState | undefined }) {
  return (
    <>
      {state?.status === "signed-in" ? (
        <SignedIn email={state.email} />
      ) : state?.status === "signing-in" ? (
        <Waiting email={state.email} />
      ) : (
        <SignIn error={state?.status === "signed-out" ? state.error : undefined} />
      )}
      <ConnectedForPublishing />
    </>
  );
}

/**
 * The other accounts Spaka publishes with (Q587): GitHub, once connected from
 * the GitHub Pages screen, where the Spaka Publish app is installed, and the
 * websites Spaka put there (Q590, version A2): indented under the account, its
 * buttons in a ··· menu so that its sentence has the row's width.
 */
function ConnectedForPublishing() {
  const github = useGitHubAccount();
  const g = s.github;
  // The install may have changed on GitHub since: read again when the page opens.
  useEffect(() => {
    void spaka.invoke("github:check");
  }, []);
  if (github?.status !== "connected" && github?.status !== "install") return null;
  return (
    <Group title={s.connected} testid="github-connected">
      <Row
        label={
          <span className="flex items-center gap-2">
            <svg viewBox="0 0 24 24" className="size-4 shrink-0 fill-current" aria-hidden="true">
              <path d={HOST_LOGOS.github} />
            </svg>
            <span data-testid="github-login">{g.name(github.login)}</span>
          </span>
        }
        detail={
          <span data-testid="github-install">
            {github.status === "install" ? g.notInstalled : github.installed === "all" ? g.all : g.selected}
          </span>
        }
      >
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="outline"
              size="icon-sm"
              tip={g.more}
              className="bg-card text-muted-foreground"
              data-testid="github-more"
            >
              <Ellipsis className="size-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {github.status === "connected" ? (
              <DropdownMenuItem data-testid="github-manage" onSelect={() => void spaka.invoke("github:open", "manage")}>
                {g.manage}
              </DropdownMenuItem>
            ) : (
              <DropdownMenuItem
                data-testid="github-install-open"
                onSelect={() => void spaka.invoke("github:open", "install")}
              >
                {g.install}
              </DropdownMenuItem>
            )}
            <DropdownMenuItem data-testid="github-disconnect" onSelect={() => void spaka.invoke("github:disconnect")}>
              {g.disconnect}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </Row>
      {github.status === "connected" && <GitHubSites login={github.login} />}
    </Group>
  );
}

/** The websites Spaka put on GitHub Pages, read from GitHub (Q590). */
function GitHubSites({ login }: { login: string }) {
  const g = s.github;
  const [sites, setSites] = useState<GitHubSite[] | null | undefined>();
  const [reads, setReads] = useState(0);
  // biome-ignore lint/correctness/useExhaustiveDependencies: read again for another account, or on Try again.
  useEffect(() => {
    let live = true;
    setSites(undefined);
    void spaka.invoke("github:sites").then((list) => live && setSites(list));
    return () => {
      live = false;
    };
  }, [login, reads]);
  const indent = "pl-9";
  if (!sites || sites.length === 0)
    return (
      <div
        className={indent}
        data-testid="github-sites"
        data-state={sites === undefined ? "reading" : sites ? "none" : "unread"}
      >
        <Row
          label={
            <span className="text-[11px] text-muted-foreground" data-testid="github-sites-note">
              {sites === undefined ? g.reading : sites ? g.none : g.unread}
            </span>
          }
        >
          {sites === null && (
            <Push tip={g.retryTip} testid="github-sites-retry" onClick={() => setReads((n) => n + 1)}>
              {g.retry}
            </Push>
          )}
        </Row>
      </div>
    );
  return (
    <div className="divide-y divide-border" data-testid="github-sites" data-state="listed">
      {sites.map((site) => {
        const address = site.url.replace(/^https?:\/\//, "").replace(/\/$/, "");
        const detail = [site.website ?? g.repository(site.id), site.updatedAt ? g.updated(ago(site.updatedAt)) : ""]
          .filter(Boolean)
          .join(" · ");
        return (
          <div key={site.id} className={indent} data-testid="github-site" data-id={site.id}>
            <Row
              label={
                <span className="break-all" data-testid="github-site-url">
                  {address}
                </span>
              }
              detail={detail}
            >
              <span className="flex items-center gap-1.5">
                <Button
                  variant="outline"
                  size="icon-sm"
                  tip={g.repositoryTip(site.id)}
                  className="bg-card"
                  data-testid="github-site-repo"
                  onClick={() => void spaka.invoke("app:open-link", site.repoUrl)}
                >
                  <svg viewBox="0 0 24 24" className="size-3.5 fill-current" aria-hidden="true">
                    <path d={HOST_LOGOS.github} />
                  </svg>
                </Button>
                <Push
                  tip={s.openTip(site.url)}
                  testid="github-site-open"
                  onClick={() => void spaka.invoke("app:open-link", site.url)}
                >
                  {s.open}
                </Push>
              </span>
            </Row>
          </div>
        );
      })}
    </div>
  );
}

function Intro({ picture, title, text }: { picture: React.ReactNode; title: string; text: string }) {
  return (
    <section className="flex flex-col items-center gap-1.5 text-center" data-setting="spaka-account">
      {picture}
      <h2 className="text-[15px] font-semibold" data-testid="spaka-title">
        {title}
      </h2>
      <p className="max-w-[440px] leading-snug text-muted-foreground">{text}</p>
    </section>
  );
}

function SignIn({ error }: { error: keyof typeof s.errors | undefined }) {
  const [email, setEmail] = useState("");
  const said = error ? s.errors[error] : "";
  return (
    <>
      <Intro
        picture={<img src={APP_ICON} alt="" className="size-12" draggable={false} />}
        title={s.title}
        text={s.pitch}
      />
      <Group caption={said ? <span className="text-destructive">{said}</span> : undefined}>
        <form
          // The hosting says what is wrong with an address, in Spaka's words, not the system's bubble.
          noValidate
          className="flex items-center gap-2 px-3 py-2"
          onSubmit={(event) => {
            event.preventDefault();
            if (email.trim()) void spaka.invoke("spaka:sign-in", email.trim());
          }}
        >
          <input
            type="email"
            autoComplete="email"
            spellCheck={false}
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder={s.placeholder}
            aria-label={s.email}
            aria-invalid={error === "bad-email" || undefined}
            className={cn(inputClass, "flex-1")}
            data-testid="spaka-email"
          />
          <Push type="submit" primary disabled={!email.trim()} tip={s.sendLinkTip} testid="spaka-send-link">
            {s.sendLink}
          </Push>
        </form>
      </Group>
    </>
  );
}

function Waiting({ email }: { email: string }) {
  return (
    <>
      <Intro
        picture={
          <span
            aria-hidden="true"
            className="flex size-12 items-center justify-center rounded-full bg-primary/15 text-primary"
          >
            <Mail className="size-6" strokeWidth={2} />
          </span>
        }
        title={s.check}
        text={s.sent(email)}
      />
      <Group>
        <Row label={s.waiting} detail={s.lasts}>
          <span className="flex items-center gap-2">
            <Loader2 className="size-3.5 animate-spin text-muted-foreground" aria-hidden="true" />
            <Push tip={s.cancelTip} testid="spaka-cancel" onClick={() => void spaka.invoke("spaka:cancel-sign-in")}>
              {s.cancel}
            </Push>
          </span>
        </Row>
      </Group>
    </>
  );
}

function SignedIn({ email }: { email: string }) {
  const [sites, setSites] = useState<SpakaSite[] | null | undefined>();
  useEffect(() => {
    let live = true;
    void spaka.invoke("spaka:sites").then((list) => live && setSites(list));
    return () => {
      live = false;
    };
  }, []);
  return (
    <>
      <Intro
        picture={<Avatar state={{ status: "signed-in", email, expires: "" }} large />}
        title={email}
        text={s.signedIn}
      />
      <Group title={s.sites} testid="spaka-sites">
        {sites === undefined ? (
          <Row label={<Loader2 className="size-3.5 animate-spin text-muted-foreground" aria-hidden="true" />} />
        ) : sites === null ? (
          <Row label={<span className="text-muted-foreground">{s.sitesUnread}</span>} />
        ) : sites.length === 0 ? (
          <Row label={<span className="text-muted-foreground">{s.noSites}</span>} />
        ) : (
          sites.map((site) => (
            <Row key={site.name} label={new URL(site.url).host}>
              <Push tip={s.openTip(site.url)} onClick={() => void spaka.invoke("app:open-link", site.url)}>
                {s.open}
              </Push>
            </Row>
          ))
        )}
      </Group>
      <Group>
        <Row id="spaka-sign-out" label={s.signOutLabel} detail={s.signOutDetail}>
          <Push tip={s.signOutTip} testid="spaka-sign-out" onClick={() => void spaka.invoke("spaka:sign-out")}>
            {s.signOut}
          </Push>
        </Row>
      </Group>
    </>
  );
}
