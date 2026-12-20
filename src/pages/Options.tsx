import Icon, { type IconName } from "@/components/Icon";

/** The Options tiles. `href` is where each tile goes. */
export const OPTIONS: { title: string; href: string; icon: IconName }[] = [
  { title: "Home Page", href: "#/home", icon: "home" },
  { title: "Accounts", href: "#/accounts", icon: "user" },
  { title: "Admin Analytics", href: "#/admin/dashboard", icon: "chart" },
  { title: "Product Plan", href: "#/plan", icon: "mindmap" },
  { title: "Product Information", href: "#/product", icon: "info" },
  { title: "Contact Details", href: "#/contact", icon: "mail" },
  { title: "Packages", href: "#/packages", icon: "package" },
  { title: "Jeevus Tool", href: "#/tool", icon: "tool" },
  { title: "Discord Bot", href: "#/discord", icon: "bot" },
];

export default function Options() {
  return (
    <main id="main" className="glass panel" tabIndex={-1}>
      <h1 className="card__title">Options</h1>
      <ul className="tiles">
        {OPTIONS.map((o) => (
          <li key={o.title}>
            <a className="tile glass glass--inset" href={o.href}>
              <Icon name={o.icon} size={36} />
              <span>{o.title}</span>
            </a>
          </li>
        ))}
      </ul>
    </main>
  );
}
