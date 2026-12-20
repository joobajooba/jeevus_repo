import { useEffect, useState } from "react";
import Icon from "@/components/Icon";
import Admin, { ADMIN_PAGES, type AdminPageId } from "@/pages/Admin";
import Home from "@/pages/Home";
import Options, { OPTIONS } from "@/pages/Options";
import Placeholder from "@/pages/Placeholder";
import Plan from "@/pages/Plan";
import Packages from "@/pages/Packages";

/*
 * Routes live in the URL hash, so links, back/forward and refresh work:
 *   #/            Home (the default)
 *   #/options     Options tiles
 *   #/plan        Product Plan (high-level mind map)
 *   #/packages    Packages (holo cards)
 *   #/<option>    Option pages (placeholders for now)
 *   #/admin/<id>  Admin Analytics (dashboard, tables, audience, plan)
 */
type Route =
  | { kind: "home" }
  | { kind: "options" }
  | { kind: "plan" }
  | { kind: "packages" }
  | { kind: "placeholder"; title: string }
  | { kind: "admin"; page: AdminPageId };

const LEGACY_ADMIN = new Set<string>(ADMIN_PAGES.map((p) => p.id));

function parseRoute(): Route {
  const parts = window.location.hash.replace(/^#\/?/, "").split("/").filter(Boolean);
  const [first = "home", second] = parts;
  if (first === "home") return { kind: "home" };
  if (first === "options") return { kind: "options" };
  if (first === "plan") return { kind: "plan" };
  if (first === "packages") return { kind: "packages" };
  if (first === "admin") {
    const page = ADMIN_PAGES.find((p) => p.id === second)?.id ?? "dashboard";
    return { kind: "admin", page };
  }
  if (LEGACY_ADMIN.has(first)) return { kind: "admin", page: first as AdminPageId }; // old links
  const option = OPTIONS.find((o) => o.href === `#/${first}`);
  if (option) return { kind: "placeholder", title: option.title };
  return { kind: "home" };
}

const NAV = [
  { label: "Home", href: "#/home", match: (r: Route) => r.kind === "home" },
  { label: "Options", href: "#/options", match: (r: Route) => r.kind !== "home" },
];

export default function App() {
  const [route, setRoute] = useState<Route>(parseRoute);

  useEffect(() => {
    const onHash = () => setRoute(parseRoute());
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  useEffect(() => {
    if (route.kind === "home") document.title = "Jeevus";
    if (route.kind === "options") document.title = "Options · Jeevus";
    if (route.kind === "plan") document.title = "Product Plan · Jeevus";
    if (route.kind === "packages") document.title = "Packages · Jeevus";
    if (route.kind === "placeholder") document.title = `${route.title} · Jeevus`;
  }, [route]);

  return (
    <div className="app">
      <a className="skip-link" href="#main" onClick={(e) => (e.preventDefault(), document.getElementById("main")?.focus())}>
        Skip to Content
      </a>

      <header className="navbar glass">
        <a className="navbar__brand" href="#/home" translate="no">
          Jeevus
        </a>
        <nav className="navbar__links" aria-label="Site">
          {NAV.map((n) => (
            <a key={n.label} className="navbar__link" href={n.href} aria-current={n.match(route) ? "page" : undefined}>
              {n.label}
            </a>
          ))}
        </nav>
        <button className="navbar__avatar" type="button" aria-label="Account" title="Account">
          <Icon name="user" size={20} />
        </button>
      </header>

      <div className="app__body">
        {route.kind === "home" && <Home />}
        {route.kind === "options" && <Options />}
        {route.kind === "plan" && <Plan />}
        {route.kind === "packages" && <Packages />}
        {route.kind === "placeholder" && <Placeholder title={route.title} />}
        {route.kind === "admin" && <Admin pageId={route.page} />}
      </div>
    </div>
  );
}
