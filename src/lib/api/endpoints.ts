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
  signInOptions: "/auth/options",
  /** Full-page navigation (not fetch): the API redirects the browser to Google. */
  googleStart: "/auth/google/start",
  accounts: "/admin/accounts",
  developerStatus: "/admin/developer/status",
  securityOverview: "/admin/security/overview",
  ownPassword: "/admin/account/password",

  // admin
  adminOverview: "/admin/overview",
  adminProjects: "/admin/projects",
  adminProject: (id: string) => `/admin/projects/${encodeURIComponent(id)}`,
  adminProjectPublish: (id: string) => `/admin/projects/${encodeURIComponent(id)}/publish`,
  adminProjectStatus: (id: string) => `/admin/projects/${encodeURIComponent(id)}/status`,
  adminAnalytics: "/admin/analytics/summary",
  adminLive: "/admin/analytics/live",
  adminSessions: "/admin/analytics/sessions",
  adminSession: (id: number) => `/admin/analytics/sessions/${id}`,
  adminDbTables: "/admin/database/tables",
  adminDbRecords: (t: string) => `/admin/database/tables/${encodeURIComponent(t)}/records`,
  adminDbExport: (t: string) => `/admin/database/tables/${encodeURIComponent(t)}/export.csv`,
  adminLeads: "/admin/leads",
  adminLeadStats: "/admin/leads/stats",
  adminLead: (id: number | string) => `/admin/leads/${encodeURIComponent(String(id))}`,
  adminInterest: (id: number | string) => `/admin/leads/interests/${encodeURIComponent(String(id))}`,
  adminLeadsExport: "/admin/leads/export.csv",
  adminCatalogueSummary: "/admin/catalogue/summary",
  adminCatalogueImport: "/admin/catalogue/import",
  adminCatalogueBatches: "/admin/catalogue/batches",
  adminCatalogueDuplicates: "/admin/catalogue/duplicates",
  adminCatalogueDuplicate: (id: number) => `/admin/catalogue/duplicates/${id}`,
  adminCatalogueProjects: "/admin/catalogue/projects",
  adminCatalogueContentStatus: (id: number) => `/admin/catalogue/projects/${id}/content-status`,

  // catalogue + leads (public)
  catalogueProjects: "/catalogue/projects",
  catalogueRecommend: "/catalogue/recommend",
  leadInterest: "/leads/interest",
  leadCustom: "/leads/custom",
  leadMe: "/leads/me",
  leadForget: "/leads/forget",
} as const;
