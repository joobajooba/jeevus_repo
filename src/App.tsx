import { useEffect, useState } from "react";
import Icon from "@/components/Icon";
import Admin, { ADMIN_PAGES, type AdminPageId } from "@/pages/Admin";
import Home from "@/pages/Home";
import Options, { OPTIONS } from "@/pages/Options";
import Placeholder from "@/pages/Placeholder";
import Plan, { PLAN_VIEWS, type PlanView } from "@/pages/Plan";
import Packages from "@/pages/Packages";
import Accounts from "@/pages/Accounts";
import Checkout from "@/pages/Checkout";
import { useAccount } from "@/data/account";
import type { PackageId } from "@/data/packages";

/*
 * Routes live in the URL hash, so links, back/forward and refresh work:
 *   #/            Home (the default)
 *   #/options     Options tiles
 *   #/plan/<mindmap|roadmap|process>  Product Plan diagrams
 *   #/packages    Packages (holo cards; a click opens checkout)
 *   #/checkout/<basic|premium>  Checkout (needs sign-in)
 *   #/accounts    Sign in / account
 *   #/<option>    Option pages (placeholders for now)
 *   #/admin/<id>  Admin Analytics (dashboard, tables, audience, plan)
 */
type Route =
  | { kind: "home" }
  | { kind: "options" }
  | { kind: "plan"; view: PlanView }
  | { kind: "packages" }
  | { kind: "accounts" }
  | { kind: "checkout"; id: PackageId }
  | { kind: "placeholder"; title: string }
  | { kind: "admin"; page: AdminPageId };

const LEGACY_ADMIN = new Set<string>(ADMIN_PAGES.map((p) => p.id));

function parseRoute(): Route {
  const parts = window.location.hash.replace(/^#\/?/, "").split("/").filter(Boolean);
  const [first = "home", second] = parts;
  if (first === "home") return { kind: "home" };
  if (first === "options") return { kind: "options" };
  if (first === "plan") {
    const view = PLAN_VIEWS.find((v) => v.id === second)?.id ?? "mindmap";
    return { kind: "plan", view };
  }
  if (first === "packages") return { kind: "packages" };
  if (first === "accounts") return { kind: "accounts" };
  if (first === "checkout") return second === "basic" || second === "premium" ? { kind: "checkout", id: second } : { kind: "packages" };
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
  const account = useAccount();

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
    if (route.kind === "accounts") document.title = "Account · Jeevus";
    if (route.kind === "checkout") document.title = "Checkout · Jeevus";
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
        <a
          className="navbar__avatar"
          href="#/accounts"
          aria-label={account ? `Account: ${account.email}` : "Sign In"}
          title={account ? account.email : "Sign In"}
          aria-current={route.kind === "accounts" ? "page" : undefined}
        >
          {account ? <span translate="no">{account.name.charAt(0)}</span> : <Icon name="user" size={20} />}
        </a>
      </header>

      <div className="app__body">
        {route.kind === "home" && <Home />}
        {route.kind === "options" && <Options />}
        {route.kind === "plan" && <Plan view={route.view} />}
        {route.kind === "packages" && <Packages />}
        {route.kind === "accounts" && <Accounts />}
        {route.kind === "checkout" && <Checkout key={route.id} packageId={route.id} />}
        {route.kind === "placeholder" && <Placeholder title={route.title} />}
        {route.kind === "admin" && <Admin pageId={route.page} />}
      </div>
    </div>
  );
}
