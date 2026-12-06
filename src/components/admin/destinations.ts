import {
  BarChart3, Bell, ClipboardList, Database, Settings, Wrench, FolderKanban, HelpCircle, ImageIcon, Inbox, Layers, LayoutDashboard, Mail, PenSquare, Radio, ShieldCheck, Users,
  type LucideIcon,
} from "lucide-react";
import { ADMIN_MODULES } from "./modules";

export type AdminRole = "OWNER" | "ADMIN" | "DEVELOPER";
/** Who sees a page in the navigation. Omitted = owners and admins. The API enforces the same rules (SecurityConfig). */
export type Destination = { href: string; label: string; section: "Daily work" | "Website" | "Account" | "Advanced tools"; icon?: LucideIcon; keywords?: string; roles?: AdminRole[] };
const EVERYONE: AdminRole[] = ["OWNER", "ADMIN", "DEVELOPER"];

/** Every admin page, in sidebar order. The sidebar and the command palette (Ctrl+K) both read this list. */
export const PRIMARY: Destination[] = [
  { href: "/admin", label: "Dashboard", section: "Daily work", icon: LayoutDashboard, keywords: "overview home stats" },
  { href: "/admin/requests", label: "Project requests", section: "Daily work", icon: ClipboardList, keywords: "customise customize quotation orders" },
  { href: "/admin/leads", label: "Students & leads", section: "Daily work", icon: Users, keywords: "people students customers registrations" },
  { href: "/admin/enquiries", label: "Contact messages", section: "Daily work", icon: Mail, keywords: "inquiries enquiries contact form" },
  { href: "/admin/notifications", label: "Notifications", section: "Daily work", icon: Bell, keywords: "alerts unread" },
  { href: "/admin/projects", label: "Website projects", section: "Website", icon: FolderKanban, keywords: "catalogue publish edit" },
  { href: "/admin/site-content", label: "Website content", section: "Website", icon: PenSquare, keywords: "settings homepage announcements faq testimonials reviews promotions whatsapp" },
  { href: "/admin/media", label: "Images", section: "Website", icon: ImageIcon, keywords: "media library upload pictures" },
  { href: "/admin/analytics", label: "Visitors & analytics", section: "Website", icon: BarChart3, keywords: "traffic reports pages" },
  { href: "/admin/security", label: "Security", section: "Account", icon: ShieldCheck, keywords: "rate limits blocked refused sign-ins attacks backups alerts ddos" },
  { href: "/admin/settings", label: "Settings", section: "Account", icon: Settings, keywords: "authorized accounts google administrators roles developer revoke password security", roles: EVERYONE },
  { href: "/admin/developer", label: "Developer tools", section: "Account", icon: Wrench, keywords: "health database migrations status technical", roles: EVERYONE },
  { href: "/admin/help", label: "Help", section: "Account", icon: HelpCircle, keywords: "how to guide", roles: EVERYONE },
];

export const ADVANCED: Destination[] = [
  { href: "/admin/catalogue", label: "Catalogue & import", section: "Advanced tools", icon: Layers },
  { href: "/admin/visitors", label: "Live visitors", section: "Advanced tools", icon: Radio, keywords: "realtime active" },
  { href: "/admin/database", label: "Database explorer", section: "Advanced tools", icon: Database, keywords: "tables export csv" },
  ...ADMIN_MODULES.filter((m) => !["projects", "enquiries"].includes(m.slug)).map((m) => ({ href: `/admin/${m.slug}`, label: m.label, section: "Advanced tools" as const, icon: Inbox, keywords: m.group })),
];

export const ALL_DESTINATIONS = [...PRIMARY, ...ADVANCED];

/** Pages hidden from the navigation, but still titled in the top bar. */
const HIDDEN: Destination[] = [
  { href: "/admin/settings/accounts", label: "Authorized accounts", section: "Account", roles: ["OWNER"] },
];

export function canSee(d: Destination, role: AdminRole | undefined) {
  return !!role && (d.roles ?? ["OWNER", "ADMIN"]).includes(role);
}

/** Whether a role may open a path (longest matching destination decides; unknown admin paths need OWNER or ADMIN). */
export function canOpen(pathname: string, role: AdminRole | undefined) {
  const hit = [...ALL_DESTINATIONS, ...HIDDEN].filter((d) => pathname === d.href || (d.href !== "/admin" && pathname.startsWith(d.href + "/"))).sort((a, b) => b.href.length - a.href.length)[0];
  return hit ? canSee(hit, role) : role === "OWNER" || role === "ADMIN";
}

/** The page title for the top bar. Longest matching prefix wins, so /admin/projects/12 reads "Website projects". */
export function titleFor(pathname: string) {
  const hit = [...ALL_DESTINATIONS, ...HIDDEN].filter((d) => pathname === d.href || (d.href !== "/admin" && pathname.startsWith(d.href + "/"))).sort((a, b) => b.href.length - a.href.length)[0];
  return hit ?? PRIMARY[0];
}
