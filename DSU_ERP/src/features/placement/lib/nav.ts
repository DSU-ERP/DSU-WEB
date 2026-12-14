// Officer navigation: a short list of sections in the sidebar, and the pages
// inside each section as tabs at the top of the page. Every existing route
// keeps its URL; this only decides where it is listed.

export type NavTab = { href: string; label: string; also?: string[]; disabled?: boolean };
export type NavSection = { id: string; label: string; href: string; tabs: NavTab[] };

export const routeMatches = (path: string, href: string) =>
  path === href || path.startsWith(`${href}/`);

export function placementNav(competencyTesting = false, studentTools = true, insights = true): NavSection[] {
  const sections: NavSection[] = [
    {
      id: "home",
      label: "Home",
      href: "/placement/overview",
      tabs: [
        { href: "/placement/overview", label: "Home" },
        // Daily/weekly updates and the PDF, PowerPoint and Excel files FRIDAY made.
        { href: "/placement/documents", label: "Reports & files" },
      ],
    },
    {
      id: "drives",
      label: "Drives",
      href: "/placement/drives",
      tabs: [
        { href: "/placement/drives", label: "Drives" },
        { href: "/placement/drive-requests", label: "Company requests" },
      ],
    },
    {
      id: "companies",
      label: "Companies",
      href: "/placement/companies",
      tabs: [
        { href: "/placement/companies", label: "Directory" },
        { href: "/placement/company-reports", label: "Reports" },
        // Each officer's own company acquisition log (juniors see only theirs).
        { href: "/placement/outreach", label: "My outreach" },
        // Publish requests for companies an officer owns, and the ones they sent.
        { href: "/placement/approvals", label: "Approvals" },
      ],
    },
    {
      id: "students",
      label: "Students",
      href: "/placement/students-ranking",
      tabs: [
        { href: "/placement/students-ranking", label: "Ranking" },
        { href: "/placement/categories", label: "Categories" },
        { href: "/placement/student-analytics", label: "Find a student", also: ["/placement/students"] },
        { href: "/placement/tests", label: "Test results" },
        ...(competencyTesting ? [{ href: "/placement/talent-intelligence", label: "Talent intelligence" }] : []),
      ],
    },
    {
      id: "offers",
      label: "Offers",
      href: "/placement/offers",
      tabs: [
        { href: "/placement/offers", label: "All offers" },
        { href: "/placement/multiple-offers", label: "Multiple offers" },
      ],
    },
    {
      id: "insights",
      label: "Insights",
      href: "/placement/insights",
      tabs: [
        { href: "/placement/insights", label: "Summary" },
        { href: "/placement/departments", label: "Departments" },
        { href: "/placement/batch", label: "Batch" },
      ],
    },
    // Chief Placement Officer only: officers' performance, leaderboard, weekly reports.
    {
      id: "team",
      label: "Team",
      href: "/placement/team",
      tabs: [
        { href: "/placement/team", label: "Performance", also: ["/placement/team/officers"] },
        { href: "/placement/team/leaderboard", label: "Leaderboard" },
        { href: "/placement/team/reports", label: "Weekly reports" },
        // Read-only: who owns which company, delayed approvals and blocked attempts.
        { href: "/placement/team/ownership", label: "Ownership" },
      ],
    },
    // The signed-in officer's own details (officers and the Chief).
    { id: "profile", label: "Profile", href: "/placement/profile", tabs: [{ href: "/placement/profile", label: "Profile" }] },
    // AI report of open jobs, internships, hackathons and contests from the web.
    { id: "news", label: "News", href: "/placement/news", tabs: [{ href: "/placement/news", label: "News" }] },
    {
      id: "tools",
      label: "Tools",
      href: "/placement/imports",
      tabs: [
        { href: "/placement/imports", label: "Data imports" },
        { href: "/placement/student-tools", label: "Student tools", ...(studentTools ? {} : { disabled: true }) },
      ],
    },
  ];
  // The Placement workspace (standard access) has no Insights, Team or News.
  return insights ? sections : sections.filter((s) => s.id !== "insights" && s.id !== "team" && s.id !== "news");
}

/** How specific a tab's match is (the longest matching href), or -1 when it does not match. */
const tabMatch = (path: string, tab: NavTab) =>
  Math.max(-1, ...[tab.href, ...(tab.also ?? [])].filter((href) => routeMatches(path, href)).map((href) => href.length));

/** The section and tab a path belongs to, or nulls (for example FRIDAY). */
export function activeNav(path: string, sections: NavSection[]) {
  if (path === "/placement") return { section: sections[0], tab: sections[0].tabs[0] };
  for (const section of sections) {
    // /placement/team/leaderboard also starts with /placement/team: the most specific tab wins.
    let tab: NavTab | null = null, best = -1;
    for (const t of section.tabs) {
      const score = tabMatch(path, t);
      if (score > best) { best = score; tab = t; }
    }
    if (tab) return { section, tab };
  }
  return { section: null, tab: null };
}
