"use client";
import { useEffect, useId, useState, type ReactNode } from "react";
import {
  BadgeCheck,
  BrainCircuit,
  CircleHelp,
  BriefcaseBusiness,
  ChartColumn,
  CodeXml,
  ExternalLink,
  FolderGit2,
  KeyRound,
  RefreshCw,
  SquareTerminal,
} from "lucide-react";
import { safeHttps } from "@/shared/http/safe-url";
import {
  HANDLE_HINTS,
  OPTIONAL_PLATFORMS,
  PLATFORMS,
  PLATFORM_LABELS,
  REQUIRED_PLATFORMS,
  accountStatus,
  authMethodLabel,
  checkToken,
  dateText,
  metricName,
  metricText,
  normalizeHandle,
  ownershipLabel,
  provenanceLabel,
  safeGitHubUrl,
  submittedSummary,
  typedFigures,
  waitText,
  type Platform,
  type PlatformAccount,
  type SkillsProfile,
  type StateBadge,
} from "../lib/skills";
import { platformsFor } from "../lib/scope";
import { useStudentScope } from "../lib/scope-context";
import { errorCode, errorDetails, errorText, skillsApi, type useSkillsProfile } from "../lib/skills-client";

type Skills = ReturnType<typeof useSkillsProfile>;
type Mode = "onboarding" | "manage";

const ICONS: Record<Platform, typeof CodeXml> = {
  github: FolderGit2,
  leetcode: CodeXml,
  hackerrank: SquareTerminal,
  linkedin: BriefcaseBusiness,
  huggingface: BrainCircuit,
  kaggle: ChartColumn,
};
const DESCRIPTIONS: Record<Platform, string> = {
  github: "Public repositories, languages and contribution activity, read through a verified connection. Private repositories are never accessed.",
  leetcode: "Your profile link. Problem counts are read from your public LeetCode profile.",
  hackerrank: "Your profile link.",
  linkedin: "A link to your public LinkedIn profile.",
  huggingface: "Public model, dataset and Space counts, read from the Hugging Face Hub for the username you enter.",
  kaggle: "Your profile link.",
};

export function Badge({ tone = "neutral", children, title }: { tone?: StateBadge["tone"]; children: ReactNode; title?: string }) {
  return <span className={`st-si-badge st-si-badge-${tone}`} title={title}>{children}</span>;
}

/** LeetCode name check: a plausibility check against the official name, not proof of ownership. */
export function NameMatchBadge({ value }: { value: PlatformAccount["nameMatch"] }) {
  if (!value) return null;
  return value === "verified" ? (
    <Badge tone="good" title="Your LeetCode username or LeetCode profile name matches your name in the university record.">
      <BadgeCheck size={11} aria-hidden="true" /> Name matches
    </Badge>
  ) : (
    <Badge tone="warn" title="Your LeetCode username and profile name do not match your name in the university record. Add your name to your LeetCode profile; it is checked again at the next sync.">
      <CircleHelp size={11} aria-hidden="true" /> Name does not match
    </Badge>
  );
}

/** Platform cards (GitHub first, then link-based platforms), limited by the portal scope. */
export function PlatformCards({ skills, mode }: { skills: Skills; mode: Mode }) {
  const scope = useStudentScope();
  const byPlatform = new Map(skills.profile.accounts.map((a) => [a.platform, a]));
  return (
    <div className="st-si-cards">
      {platformsFor(scope, PLATFORMS).map((platform) =>
        platform === "github" ? (
          <GitHubCard key={platform} skills={skills} mode={mode} account={byPlatform.get("github")} />
        ) : (
          <LinkCard key={platform} platform={platform} skills={skills} mode={mode} account={byPlatform.get(platform)} />
        ),
      )}
    </div>
  );
}

function CardFrame({
  platform,
  account,
  children,
}: {
  platform: Platform;
  account?: PlatformAccount;
  children: ReactNode;
}) {
  const Icon = ICONS[platform];
  const status = accountStatus(account);
  const titleId = useId();
  return (
    <article className="st-si-card" aria-labelledby={titleId} data-platform={platform} data-state={account?.state ?? "missing"}>
      <header className="st-si-card-head">
        <span className="st-si-card-icon" aria-hidden="true">
          <Icon size={18} strokeWidth={1.6} />
        </span>
        <div>
          <h3 id={titleId}>{PLATFORM_LABELS[platform]}</h3>
          <p>{OPTIONAL_PLATFORMS.includes(platform) ? "Optional" : "Required"}</p>
        </div>
        <Badge tone={status.tone}>{status.label}</Badge>
      </header>
      <p className="st-si-card-text">{DESCRIPTIONS[platform]}</p>
      {status.detail && <p className={`st-si-note${status.tone === "bad" ? " st-si-note-bad" : ""}`}>{status.detail}</p>}
      {children}
    </article>
  );
}

function LinkedFacts({ account }: { account: PlatformAccount }) {
  const profileUrl = safeHttps(account.profileUrl);
  const figures = submittedSummary(account.platform, typedFigures(account));
  const name = PLATFORM_LABELS[account.platform];
  const metrics = account.metrics.map((m) => ({ m, text: metricText(m) })).filter((x) => x.text && !/\.top$/.test(x.m.metric));
  return (
    <dl className="st-si-facts">
      <div>
        <dt>Profile</dt>
        <dd>
          {profileUrl ? (
            <a href={profileUrl} target="_blank" rel="noopener noreferrer">
              {account.handle}
              <ExternalLink size={12} aria-hidden="true" />
              <span className="st-visually-hidden"> (opens in a new tab)</span>
            </a>
          ) : (
            account.handle
          )}
          {account.platform === "leetcode" && <span className="st-si-namematch"><NameMatchBadge value={account.nameMatch} /></span>}
        </dd>
      </div>
      <div>
        <dt>Source</dt>
        <dd>
          {authMethodLabel(account)}
          <span className="st-si-provenance">{ownershipLabel(account.ownership)}</span>
        </dd>
      </div>
      {figures.length > 0 && (
        <div>
          <dt>Figures you entered</dt>
          <dd>
            {figures.join(". ")}
            <span className="st-si-provenance">Student submitted, not verified by DSU</span>
          </dd>
        </div>
      )}
      {metrics.length > 0 && (
        <div>
          <dt>Read from {name}</dt>
          <dd>
            {metrics.map(({ m, text }) => `${metricName(m)}: ${text}`).join(". ")}
            <span className="st-si-provenance">{provenanceLabel(metrics[0].m.verification)}, updated {dateText(metrics[0].m.collectedAt ?? account.lastSyncedAt, true)}</span>
          </dd>
        </div>
      )}
      {(account.syncStatus && account.syncStatus !== "not_applicable") && (
        <div>
          <dt>Last synced</dt>
          <dd>{dateText(account.lastSyncedAt, true)}</dd>
        </div>
      )}
    </dl>
  );
}

/** Refresh and disconnect, shared by every linked card. */
function LinkedActions({
  account,
  skills,
  mode,
  onEdit,
  editLabel = "Edit",
  setError,
  canDisconnect = !REQUIRED_PLATFORMS.includes(account.platform),
}: {
  account: PlatformAccount;
  skills: Skills;
  mode: Mode;
  onEdit?: () => void;
  editLabel?: string;
  setError: (message: string) => void;
  canDisconnect?: boolean;
}) {
  const [confirm, setConfirm] = useState(false);
  const [info, setInfo] = useState("");
  const name = PLATFORM_LABELS[account.platform];
  const syncable = ["github_app", "github_pat", "public_api"].includes(account.authMethod ?? "");
  const busy = skills.busy !== null;
  const run = async (key: string, work: () => Promise<unknown>, done?: string) => {
    setError("");
    setInfo("");
    const result = await skills.act(key, work);
    if (result.ok) {
      if (done) setInfo(done);
      return true;
    }
    const code = errorCode(result.error);
    setError(
      code === "REFRESH_LIMIT"
        ? `You can refresh ${name} once every 10 minutes. Try again ${waitText(errorDetails(result.error).retryAfterSeconds)}.`
        : errorText(result.error),
    );
    return false;
  };
  return (
    <>
      {confirm ? (
        <div className="st-si-confirm" role="group" aria-label={`Disconnect ${name}`}>
          <p>
            Disconnect {name}?{" "}
            {account.platform === "github"
              ? "The stored access is deleted and synced repositories and activity are removed."
              : "The link is removed."}
          </p>
          <div className="st-actions">
            <button
              className="st-button st-button-danger"
              disabled={busy}
              onClick={async () => {
                if (await run(`${account.platform}-disconnect`, () => skillsApi.disconnect(account.platform))) setConfirm(false);
              }}
            >
              Disconnect {name}
            </button>
            <button className="st-button st-button-secondary" disabled={busy} onClick={() => setConfirm(false)}>
              Keep it
            </button>
          </div>
        </div>
      ) : (
        <div className="st-actions st-si-card-actions">
          {mode === "manage" && syncable && (
            <button
              className="st-button st-button-secondary"
              disabled={busy}
              onClick={() => void run(`${account.platform}-refresh`, () => skillsApi.refresh(account.platform), "Refresh requested. New data appears after the background sync finishes.")}
            >
              <RefreshCw size={14} aria-hidden="true" />
              {skills.busy === `${account.platform}-refresh` ? "Requesting" : "Refresh data"}
            </button>
          )}
          {onEdit && (
            <button className="st-button st-button-secondary" disabled={busy} onClick={onEdit}>
              {editLabel}
            </button>
          )}
          {canDisconnect && (
            <button className="st-button st-button-secondary" disabled={busy} onClick={() => setConfirm(true)}>
              Disconnect
            </button>
          )}
        </div>
      )}
      {info && (
        <p className="st-success" role="status">
          {info}
        </p>
      )}
    </>
  );
}

function ErrorLine({ message }: { message: string }) {
  return message ? (
    <p className="st-error" role="alert">
      {message}
    </p>
  ) : null;
}

// ---- GitHub ---------------------------------------------------------------------
function GitHubCard({ skills, mode, account }: { skills: Skills; mode: Mode; account?: PlatformAccount }) {
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [tokenOpen, setTokenOpen] = useState(false);
  // Replacing the token of an account that is already connected.
  const [changing, setChanging] = useState(false);
  const [saved, setSaved] = useState("");
  const careerUrl = safeHttps(skills.profile.careerLinks?.github);
  // What the server told us about GitHub on this deployment.
  const [appUnavailable, setAppUnavailable] = useState(false);
  const [unavailable, setUnavailable] = useState(false);
  // The shared busy state clears when the authorize call returns, but the
  // page is still leaving for GitHub; stay busy so a second click cannot
  // start a second authorization.
  const [navigating, setNavigating] = useState(false);
  useEffect(() => {
    // Coming back with the browser's Back button restores this page from
    // the back/forward cache: make the button usable again.
    const shown = (event: PageTransitionEvent) => {
      if (event.persisted) setNavigating(false);
    };
    window.addEventListener("pageshow", shown);
    return () => window.removeEventListener("pageshow", shown);
  }, []);
  const linked = account?.state === "linked";
  const reconnect = linked && account?.syncError === "CREDENTIAL_INVALID";
  const busy = skills.busy !== null || navigating;
  const notConfigured = (code?: string) => {
    if (code === "INTEGRATIONS_NOT_CONFIGURED") {
      setUnavailable(true);
      setTokenOpen(false);
      setChanging(false);
      setNotice("");
      return true;
    }
    if (code === "GITHUB_APP_NOT_CONFIGURED") {
      setAppUnavailable(true);
      setTokenOpen(true);
      setNotice("Connecting through GitHub is not set up on this server yet. You can connect with a fine-grained token instead.");
      return true;
    }
    return false;
  };
  const connect = async () => {
    if (busy) return;
    setError("");
    setNavigating(true);
    const result = await skills.act("github-authorize", () => skillsApi.authorizeGitHub(), { reload: false });
    if (result.ok) {
      const url = safeGitHubUrl(result.value.url);
      if (url) window.location.assign(url);
      else {
        setNavigating(false);
        setError("GitHub could not be opened. Please try again.");
      }
      return;
    }
    setNavigating(false);
    if (!notConfigured(errorCode(result.error))) setError(errorText(result.error));
  };
  const options = (
    <>
      {unavailable ? (
        <p className="st-si-note st-si-note-warn" role="status">
          GitHub connection is not available on this server yet. GitHub is required before skills-profile setup can finish.
        </p>
      ) : (
        notice && (
          <p className="st-si-note st-si-note-warn" role="status">
            {notice}
          </p>
        )
      )}
      <div className="st-actions st-si-card-actions">
        {/* The skills profile offers the token only; onboarding also offers GitHub's own page. */}
        {mode === "onboarding" && !appUnavailable && !unavailable && (
          <button className="st-button" disabled={busy} onClick={() => void connect()}>
            <FolderGit2 size={15} aria-hidden="true" />
            {skills.busy === "github-authorize" || navigating ? "Opening GitHub" : reconnect ? "Reconnect with GitHub" : "Connect with GitHub"}
          </button>
        )}
        {!unavailable && (
          <button
            className={mode === "manage" ? "st-button" : "st-button st-button-secondary"}
            aria-expanded={tokenOpen}
            aria-controls="github-token-form"
            disabled={busy}
            onClick={() => setTokenOpen(!tokenOpen)}
          >
            <KeyRound size={14} aria-hidden="true" />
            Use a fine-grained token
          </button>
        )}
      </div>
      {tokenOpen && !unavailable && <TokenForm skills={skills} onUnavailable={notConfigured} />}
    </>
  );
  return (
    <CardFrame platform="github" account={account}>
      {linked && account && <LinkedFacts account={account} />}
      {linked && account ? (
        <>
          {reconnect && options}
          {changing && !reconnect ? (
            <TokenForm
              skills={skills}
              onUnavailable={notConfigured}
              replacing
              onSaved={() => {
                setChanging(false);
                setSaved("Your new token is saved. Your repositories are being read again in the background.");
              }}
              onCancel={() => setChanging(false)}
            />
          ) : (
            <LinkedActions
              account={account}
              skills={skills}
              mode={mode}
              setError={setError}
              editLabel={account.authMethod === "github_pat" ? "Change token" : "Use a token instead"}
              onEdit={mode === "manage" && !reconnect && !unavailable ? () => { setSaved(""); setChanging(true); } : undefined}
            />
          )}
          {saved && !changing && <p className="st-success" role="status">{saved}</p>}
        </>
      ) : (
        <>
          {careerUrl && (
            <p className="st-si-note">
              From your profile:{" "}
              <a href={careerUrl} target="_blank" rel="noopener noreferrer">{careerUrl.replace(/^https:\/\/(www\.)?/, "")}<span className="st-visually-hidden"> (opens in a new tab)</span></a>.
              {" "}Add a token to show your repositories and activity.
            </p>
          )}
          {options}
        </>
      )}
      <ErrorLine message={error} />
    </CardFrame>
  );
}

function TokenForm({
  skills,
  onUnavailable,
  replacing = false,
  onSaved,
  onCancel,
}: {
  skills: Skills;
  onUnavailable: (code?: string) => boolean;
  /** GitHub is already connected and the student is changing its token. */
  replacing?: boolean;
  onSaved?: () => void;
  onCancel?: () => void;
}) {
  // The token lives only in this input until it is sent, and is cleared after
  // every attempt so it is never displayed again.
  const [token, setToken] = useState("");
  const [error, setError] = useState("");
  const id = useId();
  const busy = skills.busy !== null;
  return (
    <form
      id="github-token-form"
      className="st-si-token"
      autoComplete="off"
      onSubmit={async (e) => {
        e.preventDefault();
        const problem = checkToken(token);
        if (problem) {
          setError(problem);
          return;
        }
        setError("");
        const value = token.trim();
        setToken("");
        const result = await skills.act("github-token", () => skillsApi.githubToken(value));
        if (result.ok) onSaved?.();
        else if (!onUnavailable(errorCode(result.error))) setError(errorText(result.error));
      }}
    >
      <p className="st-si-token-title">{replacing ? "Change your GitHub token" : "Create a read-only fine-grained token"}</p>
      {replacing && (
        <p className="st-si-fine">
          Your saved token cannot be shown. Paste a new one to replace it; the current one stays in use until GitHub accepts the new one. A token from a different GitHub account replaces the connected account and its repositories.
        </p>
      )}
      <ol>
        <li>
          On GitHub, open Settings, Developer settings, Fine-grained tokens, then{" "}
          <a href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noopener noreferrer">
            Generate new token
            <span className="st-visually-hidden"> (opens in a new tab)</span>
          </a>
          .
        </li>
        <li>Resource owner: your personal account. Choose an expiry date.</li>
        <li>Repository access: Public repositories (read-only).</li>
        <li>Permissions: leave every permission at No access. Public data needs no write access and no private repositories.</li>
      </ol>
      <p className="st-si-fine">The token is encrypted on the DSU server, used only to read public data, and never shown again.</p>
      <label htmlFor={id}>{replacing ? "New fine-grained token" : "Fine-grained token"}</label>
      <div className="st-si-inline">
        <input
          id={id}
          className="st-input"
          type="password"
          name="github-fine-grained-token"
          autoComplete="off"
          spellCheck={false}
          autoCapitalize="off"
          placeholder="github_pat_"
          value={token}
          onChange={(e) => setToken(e.target.value)}
          aria-invalid={!!error}
        />
        <button className="st-button" disabled={busy}>
          {skills.busy === "github-token" ? "Checking" : replacing ? "Save new token" : "Connect with token"}
        </button>
        {onCancel && (
          <button type="button" className="st-button st-button-secondary" disabled={busy} onClick={onCancel}>
            Cancel
          </button>
        )}
      </div>
      <ErrorLine message={error} />
    </form>
  );
}

// ---- Link-based platforms ------------------------------------------------------
function LinkCard({ platform, skills, mode, account }: { platform: Exclude<Platform, "github">; skills: Skills; mode: Mode; account?: PlatformAccount }) {
  const linked = account?.state === "linked";
  const [editing, setEditing] = useState(!linked);
  const [error, setError] = useState("");
  const name = PLATFORM_LABELS[platform];
  const busy = skills.busy !== null;
  useEffect(() => {
    // After a disconnect or a server change, show the form again.
    if (!linked) setEditing(true);
  }, [linked]);
  const declare = async () => {
    setError("");
    const result = await skills.act(`${platform}-none`, () => skillsApi.declareNone(platform));
    if (!result.ok) setError(errorText(result.error));
  };
  return (
    <CardFrame platform={platform} account={account}>
      {linked && account && !editing && (
        <>
          <LinkedFacts account={account} />
          <LinkedActions account={account} skills={skills} mode={mode} onEdit={() => setEditing(true)} setError={setError} />
        </>
      )}
      {(!linked || editing) && (
        <LinkForm
          platform={platform}
          account={account}
          skills={skills}
          onSaved={() => setEditing(false)}
          onCancel={linked ? () => setEditing(false) : undefined}
        />
      )}
      {!REQUIRED_PLATFORMS.includes(platform) && !linked && account?.state !== "declared_none" && (
        <div className="st-actions st-si-card-actions">
          <button className="st-button st-button-secondary" disabled={busy} onClick={() => void declare()}>
            I don&rsquo;t use {name}
          </button>
        </div>
      )}
      <ErrorLine message={error} />
    </CardFrame>
  );
}

function LinkForm({
  platform,
  account,
  skills,
  onSaved,
  onCancel,
}: {
  platform: Exclude<Platform, "github">;
  account?: PlatformAccount;
  skills: Skills;
  onSaved: () => void;
  onCancel?: () => void;
}) {
  const [value, setValue] = useState(
    // A link already on the student's profile is offered, not asked for again.
    account?.state === "linked" ? account.profileUrl ?? account.handle ?? "" : (platform === "leetcode" && skills.profile.careerLinks?.leetcode) || "",
  );
  const [error, setError] = useState("");
  const id = useId();
  const name = PLATFORM_LABELS[platform];
  const busy = skills.busy !== null;
  return (
    <form
      className="st-si-form"
      noValidate
      onSubmit={async (e) => {
        e.preventDefault();
        setError("");
        if (!normalizeHandle(platform, value)) {
          setError(`Enter a valid ${name} username or profile link. ${HANDLE_HINTS[platform]}.`);
          return;
        }
        const result = await skills.act(`${platform}-link`, () => skillsApi.link(platform, value.trim()));
        if (result.ok) onSaved();
        else setError(errorText(result.error));
      }}
    >
      <label htmlFor={id}>{platform === "linkedin" ? "LinkedIn profile link" : `${name} profile link or username`}</label>
      <input
        id={id}
        className="st-input"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        placeholder={platform === "linkedin" ? "https://www.linkedin.com/in/your-name" : "Profile link or username"}
        autoComplete="off"
        spellCheck={false}
        aria-describedby={`${id}-hint`}
      />
      <small id={`${id}-hint`} className="st-si-fine">
        {HANDLE_HINTS[platform]}
      </small>
      <ErrorLine message={error} />
      <div className="st-actions st-si-card-actions">
        <button className="st-button" disabled={busy}>
          {skills.busy === `${platform}-link` ? "Saving" : `Save ${name}`}
        </button>
        {onCancel && (
          <button type="button" className="st-button st-button-secondary" disabled={busy} onClick={onCancel}>
            Cancel
          </button>
        )}
      </div>
    </form>
  );
}

/** Platform states as a compact list (review step and dashboard). */
export function PlatformStateList({ profile }: { profile: SkillsProfile }) {
  const scope = useStudentScope();
  const byPlatform = new Map(profile.accounts.map((a) => [a.platform, a]));
  return (
    <ul className="st-si-statelist">
      {platformsFor(scope, PLATFORMS).map((platform) => {
        const account = byPlatform.get(platform);
        const status = accountStatus(account);
        return (
          <li key={platform}>
            <span>
              <strong>{PLATFORM_LABELS[platform]}</strong>
              {account?.state === "linked" && account.handle && <small>{account.handle}</small>}
              {account?.state === "linked" && platform === "leetcode" && <NameMatchBadge value={account.nameMatch} />}
              {account?.state === "linked" && <small className="st-si-provenance">{ownershipLabel(account.ownership)}</small>}
            </span>
            <Badge tone={status.tone}>{status.label}</Badge>
          </li>
        );
      })}
    </ul>
  );
}
