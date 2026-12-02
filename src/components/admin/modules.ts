export type AdminModule = {
  slug: string;
  label: string;
  group: string;
  endpoint: string; // under /admin on Spring Boot
  statuses?: string[]; // enables status dropdown -> PATCH {endpoint}/{id}/status
  publishable?: boolean; // enables publish/unpublish -> PATCH {endpoint}/{id}/publish
  note?: string;
};

/** Each module is a thin, permission-aware view over a Spring Boot admin endpoint. No CRM modules. */
export const ADMIN_MODULES: AdminModule[] = [
  { slug: "projects", label: "Projects", group: "Projects", endpoint: "/admin/projects", publishable: true },
  { slug: "domains", label: "Domains", group: "Projects", endpoint: "/admin/domains" },
  { slug: "branches", label: "Branches", group: "Projects", endpoint: "/admin/branches" },
  { slug: "technologies", label: "Technologies", group: "Projects", endpoint: "/admin/technologies" },
  { slug: "topic-import", label: "Topic import", group: "Projects", endpoint: "/admin/topic-imports", publishable: true, note: "Imported PDF/CSV topics arrive as drafts. Review duplicates, assign categories, then publish." },
  { slug: "custom-requests", label: "Custom project requests", group: "Submissions", endpoint: "/admin/custom-requests", statuses: ["NEW", "IN_REVIEW", "RESPONDED", "CLOSED"] },
  { slug: "enquiries", label: "Contact enquiries", group: "Submissions", endpoint: "/admin/enquiries", statuses: ["NEW", "IN_REVIEW", "RESPONDED", "CLOSED"] },
  { slug: "students", label: "Student accounts", group: "People", endpoint: "/admin/students" },
  { slug: "chatbot", label: "Chatbot conversations", group: "People", endpoint: "/admin/chatbot/conversations" },
  { slug: "faqs", label: "FAQs", group: "Content", endpoint: "/admin/faqs", publishable: true },
  { slug: "knowledge-base", label: "Knowledge base", group: "Content", endpoint: "/admin/knowledge-documents" },
  { slug: "content", label: "Website content", group: "Content", endpoint: "/admin/pages", publishable: true },
  { slug: "blog", label: "Blog", group: "Content", endpoint: "/admin/articles", publishable: true },
  { slug: "testimonials", label: "Testimonials", group: "Content", endpoint: "/admin/testimonials", publishable: true },
  { slug: "media", label: "Media library", group: "Content", endpoint: "/admin/media" },
  { slug: "notifications", label: "Notifications", group: "System", endpoint: "/admin/notifications" },
  { slug: "admin-users", label: "Admin users", group: "System", endpoint: "/admin/users" },
  { slug: "roles", label: "Roles & permissions", group: "System", endpoint: "/admin/roles" },
  { slug: "audit", label: "Audit history", group: "System", endpoint: "/admin/audit-logs" },
  { slug: "seo", label: "SEO settings", group: "System", endpoint: "/admin/seo" },
  { slug: "settings", label: "Website settings", group: "System", endpoint: "/admin/settings" },
];
