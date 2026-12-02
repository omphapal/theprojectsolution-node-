/**
 * Every endpoint the frontend expects from the Spring Boot backend.
 * Adjust these paths to match your real controllers; the full contract
 * is documented in docs/API_REQUIREMENTS.md.
 */
export const E = {
  // public
  projects: "/projects",
  project: (slug: string) => `/projects/${encodeURIComponent(slug)}`,
  projectSuggest: "/projects/suggest",
  relatedProjects: (slug: string) => `/projects/${encodeURIComponent(slug)}/related`,
  domains: "/domains",
  branches: "/branches",
  degrees: "/degrees",
  projectTypes: "/project-types",
  technologies: "/technologies",
  faqs: "/faqs",
  testimonials: "/testimonials",
  siteSettings: "/content/site-settings",
  page: (slug: string) => `/content/pages/${encodeURIComponent(slug)}`,
  articles: "/articles",
  article: (slug: string) => `/articles/${encodeURIComponent(slug)}`,
  enquiry: "/enquiries",
  customRequest: "/requests/custom",
  chat: "/chat/messages",
  analyticsEvent: "/analytics/events",

  // auth (existing Spring Security session)
  csrf: "/auth/csrf",
  login: "/auth/login",
  logout: "/auth/logout",
  session: "/auth/me",

  // admin
  adminOverview: "/admin/overview",
  adminProjects: "/admin/projects",
  adminProject: (id: string) => `/admin/projects/${encodeURIComponent(id)}`,
  adminProjectPublish: (id: string) => `/admin/projects/${encodeURIComponent(id)}/publish`,
  adminProjectStatus: (id: string) => `/admin/projects/${encodeURIComponent(id)}/status`,
  adminAnalytics: "/admin/analytics/summary",
  adminLive: "/admin/analytics/live",
  adminLiveStream: "/admin/analytics/stream",
  adminDbTables: "/admin/database/tables",
  adminDbRecords: (t: string) => `/admin/database/tables/${encodeURIComponent(t)}/records`,
  adminDbExport: (t: string) => `/admin/database/tables/${encodeURIComponent(t)}/export.csv`,
} as const;
