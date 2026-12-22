"use client";
import { FactoryMark } from "@/components/factory/FactoryMark";
import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Bot,
  Award,
  BriefcaseBusiness,
  Building2,
  ChartLine,
  House,
  LogOut,
  Menu,
  Moon,
  Newspaper,
  PanelLeft,
  Sun,
  Users,
  Wrench,
  UsersRound,
  UserRound,
  X,
  type LucideIcon,
} from "lucide-react";
import { activeNav, placementNav } from "@/features/placement/lib/nav";
import { signOut } from "@/app/login/actions";
import { NotificationBell } from "@/shared/notifications/Notifications";

const ICONS: Record<string, LucideIcon> = {
  home: House,
  drives: BriefcaseBusiness,
  companies: Building2,
  students: Users,
  offers: Award,
  insights: ChartLine,
  team: UsersRound,
  news: Newspaper,
  tools: Wrench,
};


/** "Asha Rao" -> "AR"; a single word gives its first letter. */
const initials = (name: string) =>
  name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("") || "?";

export function Workspace({
  children,
  competencyTesting = false,
  studentTools = true,
  insights = true,
  user = null,
}: {
  children: React.ReactNode;
  competencyTesting?: boolean;
  studentTools?: boolean;
  insights?: boolean;
  /** The signed-in officer, for the profile link at the foot of the sidebar. */
  user?: { name: string; role: string } | null;
}) {
  const path = usePathname();
  const sections = placementNav(competencyTesting, studentTools, insights);
  // Full access is the Placement-Officer workspace; standard is Placement (no Insights).
  const name = insights ? "Placement-Officer" : "Placement";
  const active = activeNav(path, sections);
  const onFriday = path.startsWith("/placement/assistants/friday");

  const drawer = useRef<HTMLDialogElement>(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  const closeDrawer = () => { drawer.current?.close(); setMobileOpen(false); };

  // Close mobile drawer on route change.
  useEffect(() => { drawer.current?.close(); setMobileOpen(false); }, [path]);

  // Close drawer when viewport grows to desktop width.
  useEffect(() => {
    const media = window.matchMedia("(min-width: 1024px)");
    const closeOnDesktop = () => { if (media.matches) { drawer.current?.close(); setMobileOpen(false); } };
    media.addEventListener("change", closeOnDesktop);
    return () => media.removeEventListener("change", closeOnDesktop);
  }, []);

  const [collapsed, setCollapsed] = useState(false),
    [theme, setTheme] = useState("light"),
    [isMobile, setIsMobile] = useState(false);

  // Preferences are read after mount so the server and first client render
  // agree; stored values are validated before use.
  useEffect(() => {
    try {
      setTheme(
        localStorage.getItem("dsu-placement-theme") === "dark" ? "dark" : "light",
      );
      setCollapsed(localStorage.getItem("dsu-placement-collapsed") === "true");
    } catch {}
  }, []);

  // Track whether we are in mobile/tablet drawer mode (< 1024px).
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 1023px)");
    setIsMobile(mq.matches);
    const handler = (e: MediaQueryListEvent) => {
      setIsMobile(e.matches);
      if (!e.matches) setMobileOpen(false);
    };
    mq.addEventListener("change", handler);
    return () => mq.removeEventListener("change", handler);
  }, []);


  const toggleTheme = () => {
    const next = theme === "light" ? "dark" : "light";
    setTheme(next);
    try { localStorage.setItem("dsu-placement-theme", next); } catch {}
  };
  const toggleSidebar = () => {
    if (isMobile) {
      setMobileOpen((o) => !o);
      return;
    }
    const next = !collapsed;
    setCollapsed(next);
    try { localStorage.setItem("dsu-placement-collapsed", String(next)); } catch {}
  };

  const navigation = (mobile = false) => (
    <nav
      id={mobile ? "placement-mobile-nav" : "placement-nav"}
      aria-label={mobile ? `Mobile ${name} navigation` : `${name} navigation`}
    >
      {sections.map(({ id, label, href }) => {
        const Icon = ICONS[id] ?? House;
        const current = active.section?.id === id;
        return (
          <Link key={id} href={href}
            className={id === "tools" ? "po-nav-tools" : undefined}
            aria-current={current ? "page" : undefined}
            title={!mobile && collapsed && !isMobile ? label : undefined}
            onClick={mobile ? closeDrawer : undefined}
          >
            <Icon size={16} aria-hidden="true" /><span className="po-nav-label">{label}</span>
          </Link>
        );
      })}
    </nav>
  );
  // The signed-in officer's name and role; opens their profile.
  const profileLink = (drawerLink = false) => {
    const who = user?.name || "Your profile";
    const role = user?.role || name;
    const here = path.startsWith("/placement/profile");
    return (
      <Link
        href="/placement/profile"
        className="po-account"
        aria-current={here ? "page" : undefined}
        aria-label={`Profile: ${who}, ${role}`}
        title={collapsed && !isMobile && !drawerLink ? `${who} · Profile` : undefined}
        onClick={drawerLink ? closeDrawer : undefined}
      >
        <span className="po-account-avatar" aria-hidden="true">
          {user?.name ? initials(user.name) : <UserRound size={16} />}
        </span>
        <span className="po-account-text" aria-hidden="true">
          <strong>{who}</strong>
          <small>{role}</small>
        </span>
      </Link>
    );
  };
  const tabs = !onFriday && active.section && active.section.tabs.length > 1 ? active.section : null;

  return (
    <div
      className={`erp-shell po-shell po-${theme}${collapsed && !isMobile ? " po-collapsed" : ""}${mobileOpen ? " po-mobile-open" : ""}`}
    >
      <a href="#placement-content" className="po-skip">
        Skip to content
      </a>
      <aside className="erp-sidebar" id="placement-sidebar">
        {/* The student portal's lockup: the official seal, then "DSU" and the portal name. */}
        <Link href="/placement" className="erp-wordmark po-brand" aria-label={`DSU ${name}, Home`}>
          <span className="po-brand-mark">
            <Image src="/assets/college/dsu-seal-crest.png" alt="" width={192} height={192} priority />
          </span>
          <span className="po-brand-name" aria-hidden="true">
            <strong>DSU</strong>
            <small>{name.toUpperCase()}</small>
          </span>
        </Link>
        <FactoryMark />
        {navigation()}
        <div className="erp-sidebar-bottom">
          {profileLink()}
          <form action={signOut}>
            <button
              className="erp-secondary po-signout"
              title={collapsed && !isMobile ? "Sign out" : undefined}
            >
              <LogOut size={15} aria-hidden="true" />
              <span className="po-nav-label">Sign out</span>
            </button>
          </form>
        </div>
      </aside>
      {/* Mobile/tablet overlay drawer (dialog) */}
      <dialog
        className="po-mobile-drawer"
        ref={drawer}
        aria-labelledby="po-drawer-title"
        onClose={() => setMobileOpen(false)}
        onClick={(e) => { if (e.target === e.currentTarget) closeDrawer(); }}
      >
        <div className="po-drawer-heading">
          <strong id="po-drawer-title">DSU / {name}</strong>
          <button type="button" className="erp-secondary" onClick={closeDrawer}>
            <X size={15} aria-hidden="true" />Close
          </button>
        </div>
        {navigation(true)}
        <div className="po-drawer-account">
          {profileLink(true)}
          <form action={signOut}>
            <button className="erp-secondary po-signout">
              <LogOut size={16} aria-hidden="true" />Sign out
            </button>
          </form>
        </div>
      </dialog>
      <div className="erp-workspace">
        <header className="erp-topbar po-topbar">
          {/* Desktop: toggle sidebar collapse */}
          <button
            type="button"
            className="po-desktop-nav-toggle"
            onClick={toggleSidebar}
            aria-controls="placement-sidebar"
            aria-expanded={!collapsed}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            <PanelLeft size={17} aria-hidden="true" />
            {collapsed ? "Expand sidebar" : "Collapse sidebar"}
          </button>
          {/* Mobile/tablet: open overlay drawer */}
          <button
            type="button"
            className="po-mobile-nav-toggle"
            aria-haspopup="dialog"
            aria-expanded={mobileOpen}
            aria-controls="placement-mobile-nav"
            onClick={() => { drawer.current?.showModal(); setMobileOpen(true); }}
          >
            <Menu size={17} aria-hidden="true" />Menu
          </button>
          <span className="po-topbar-identity">Training &amp; Placement Cell</span>
          <Link
            href="/placement/assistants/friday"
            className="po-topbar-friday"
            aria-current={onFriday ? "page" : undefined}
          >
            <Bot size={15} aria-hidden="true" />F.R.I.D.A.Y.
          </Link>
          <NotificationBell className="po-topbar-bell" />
          <button
            type="button"
            className="po-topbar-theme-btn"
            onClick={toggleTheme}
            aria-label={`Switch to ${theme === "light" ? "dark" : "light"} theme`}
          >
            {theme === "light"
              ? <><Moon size={14} aria-hidden="true" /><span className="po-topbar-theme-label">Dark</span></>
              : <><Sun size={14} aria-hidden="true" /><span className="po-topbar-theme-label">Light</span></>
            }
          </button>
        </header>
        <main
          id="placement-content"
          className={
            onFriday
              ? "erp-main po-main-flush"
              : active.section?.id === "home" || path === "/placement/insights" ? "erp-main po-overview-main" : "erp-main"
          }
          tabIndex={-1}
        >
          {/* Keyed by path so each page plays the entrance transition. */}
          {tabs && (
            <nav className="po-section-tabs" aria-label={`${tabs.label} pages`}>
              {tabs.tabs.map((tab) =>
                tab.disabled ? (
                  <span key={tab.href} className="po-tab-disabled" aria-disabled="true" title="Not available">
                    {tab.label}
                  </span>
                ) : (
                  <Link key={tab.href} href={tab.href} aria-current={active.tab?.href === tab.href ? "page" : undefined}>
                    {tab.label}
                  </Link>
                ),
              )}
            </nav>
          )}
          <div className="po-route" key={path}>{children}</div>
        </main>
      </div>
    </div>
  );
}
