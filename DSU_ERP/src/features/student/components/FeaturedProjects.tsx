"use client";
import { useEffect, useRef, useState } from "react";
import { ExternalLink, Pin, Star } from "lucide-react";
import { safeHttps } from "@/shared/http/safe-url";
import {
  FEATURED_LIMIT,
  dateText,
  featuredSourceLabel,
  featuredPlaces,
  repositorySources,
  savedSelection,
  toggleFeatured,
  type FeaturedProject,
  type SkillsProfile,
} from "../lib/skills";
import { errorText, skillsApi, type useSkillsProfile } from "../lib/skills-client";
import { Badge } from "./PlatformCards";

type Skills = ReturnType<typeof useSkillsProfile>;

/** Read-only featured projects (dashboard and preview). */
export function FeaturedList({ featured }: { featured: FeaturedProject[] }) {
  return (
    <ul className="st-si-projects">
      {featured.map((f) => {
        const url = safeHttps(f.repo.url);
        return (
        <li key={f.repo.repoId}>
          <div className="st-si-project-head">
            {url ? (
              <a href={url} target="_blank" rel="noopener noreferrer">
                {f.repo.name}
                <ExternalLink size={12} aria-hidden="true" />
                <span className="st-visually-hidden"> (opens in a new tab)</span>
              </a>
            ) : (
              <strong>{f.repo.name}</strong>
            )}
            <Badge tone={f.source === "github_pinned" ? "neutral" : "good"}>{featuredSourceLabel(f.source)}</Badge>
          </div>
          {f.repo.description && <p>{f.repo.description}</p>}
          <small>
            {[f.repo.primaryLanguage, typeof f.repo.stars === "number" ? `${f.repo.stars} ${f.repo.stars === 1 ? "star" : "stars"}` : null, f.repo.pushedAt ? `Last pushed ${dateText(f.repo.pushedAt)}` : null]
              .filter(Boolean)
              .join(". ")}
          </small>
        </li>
        );
      })}
    </ul>
  );
}

// Repositories shown before the list scrolls.
const VISIBLE_REPOS = 3;

/** Choose up to three public repositories; pinned ones are shown first. */
export function FeaturedPicker({ skills }: { skills: Skills }) {
  const profile: SkillsProfile = skills.profile;
  const github = profile.accounts.find((a) => a.platform === "github" && a.state === "linked");
  const serverSelection = savedSelection(profile.github).join(",");
  const [selected, setSelected] = useState<string[]>(() => savedSelection(profile.github));
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  // Why a checkbox did not change, shown above the list where it is seen.
  const [full, setFull] = useState("");
  const listRef = useRef<HTMLUListElement>(null);
  const [listHeight, setListHeight] = useState<number>();
  const [atEnd, setAtEnd] = useState(true);
  const repoCount = profile.github.repositories.length;
  useEffect(() => {
    setSelected(serverSelection ? serverSelection.split(",") : []);
  }, [serverSelection]);
  // Fit the list to the first VISIBLE_REPOS rows, whatever their height.
  useEffect(() => {
    const list = listRef.current;
    if (!list) return;
    const fit = () => {
      const last = list.children[VISIBLE_REPOS - 1] as HTMLElement | undefined;
      const height = list.children.length > VISIBLE_REPOS && last ? last.offsetTop + last.offsetHeight : undefined;
      setListHeight(height);
      setAtEnd(!height || list.scrollTop + list.clientHeight >= list.scrollHeight - 2);
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(list);
    return () => observer.disconnect();
  }, [repoCount, github]);
  if (!github)
    return <p className="st-si-hidden">Connect GitHub to choose featured projects. Repositories are read from your public GitHub profile only.</p>;
  const repos = profile.github.repositories;
  if (!repos.length)
    return <p className="st-si-hidden">Your public repositories appear here after GitHub finishes syncing. Syncing runs in the background.</p>;
  const pinned = profile.github.pinned.map((r) => String(r.repoId));
  const places = featuredPlaces(selected, pinned);
  return (
    <form
      className="st-si-picker"
      onSubmit={async (e) => {
        e.preventDefault();
        setError("");
        setMessage("");
        setFull("");
        const result = await skills.act("featured", () => skillsApi.featured(selected));
        if (result.ok) setMessage("Featured projects saved.");
        else setError(errorText(result.error));
      }}
    >
      <p className="st-si-fine">
        Projects pinned on GitHub appear first. Your selections fill the remaining places, up to {FEATURED_LIMIT} featured projects in total.
        {places.pins >= FEATURED_LIMIT ? " You already have three or more pinned repositories, so they fill every place. Your saved choices are kept for when you unpin one." : ""}
      </p>
      <div className="st-si-picker-bar">
        <p className="st-si-count" aria-live="polite">
          {places.filled} of {FEATURED_LIMIT} featured
          {places.filled > 0 && ` (${[places.pins ? `${places.pins} pinned on GitHub` : "", places.chosen ? `${places.chosen} chosen by you` : ""].filter(Boolean).join(", ")})`}
        </p>
        <small>{repositorySources(repos, github.handle)}. Forks are not listed.</small>
      </div>
      <p className="st-si-fine">Click a name to open it on GitHub. Tick a row to feature it.</p>
      {full && <p className="st-si-note st-si-note-warn" role="status">{full}</p>}
      <ul
        ref={listRef}
        className="st-si-picker-list"
        data-scroll={listHeight ? (atEnd ? "end" : "more") : undefined}
        style={listHeight ? { maxHeight: listHeight } : undefined}
        onScroll={(e) => {
          const list = e.currentTarget;
          setAtEnd(list.scrollTop + list.clientHeight >= list.scrollHeight - 2);
        }}
      >
        {repos.map((repo) => {
          const checked = selected.includes(repo.repoId);
          const url = safeHttps(repo.url);
          return (
            <li key={repo.repoId} data-checked={checked}>
              <label className="st-si-pick">
                <input
                  type="checkbox"
                  aria-label={`Feature ${repo.name}`}
                  checked={checked}
                  onChange={() => {
                    const next = toggleFeatured(selected, repo.repoId, pinned);
                    setSelected(next.selected);
                    setMessage("");
                    setFull(next.full ? places.pins ? `All ${FEATURED_LIMIT} places are used, counting your GitHub pins. Clear a choice or unpin a repository on GitHub first.` : `You can choose up to ${FEATURED_LIMIT} projects. Clear one to choose another.` : "");
                  }}
                />
                <span>
                  {url ? (
                    <a href={url} target="_blank" rel="noopener noreferrer">
                      {repo.name}
                      <ExternalLink size={12} aria-hidden="true" />
                      <span className="st-visually-hidden"> (opens on GitHub in a new tab)</span>
                    </a>
                  ) : (
                    <strong>{repo.name}</strong>
                  )}
                  {repo.description && <small className="st-si-picker-desc" title={repo.description}>{repo.description}</small>}
                  {(repo.primaryLanguage || typeof repo.stars === "number") && <small className="st-si-picker-meta">
                    {repo.primaryLanguage && <span><i aria-hidden="true" />{repo.primaryLanguage}</span>}
                    {typeof repo.stars === "number" && <span><Star size={11} aria-hidden="true" />{repo.stars} {repo.stars === 1 ? "star" : "stars"}</span>}
                  </small>}
                </span>
              </label>
              <span className="st-si-tags">
                {repo.pinned && (
                  <Badge>
                    <Pin size={11} aria-hidden="true" /> Pinned on GitHub
                  </Badge>
                )}
                {checked && (
                  <Badge tone="good">
                    <Star size={11} aria-hidden="true" /> Selected by you
                  </Badge>
                )}
              </span>
            </li>
          );
        })}
      </ul>
      {listHeight && !atEnd && <p className="st-si-picker-more">Scroll to see all {repos.length} repositories</p>}
      {error && (
        <p className="st-error" role="alert">
          {error}
        </p>
      )}
      {message && (
        <p className="st-si-note" role="status">
          {message}
        </p>
      )}
      <div className="st-actions">
        <button className="st-button" disabled={skills.busy !== null}>
          {skills.busy === "featured" ? "Saving" : "Save featured projects"}
        </button>
      </div>
    </form>
  );
}
