export type Paged<T> = { items: T[]; total: number; page: number; pageSize: number };
export type ProjectStatus = "DRAFT" | "PUBLISHED" | "UNPUBLISHED" | "ARCHIVED";
export type ProjectDocument = { title: string; url: string; kind?: string; sizeBytes?: number };

export type Project = {
  id: number | string;
  slug: string;
  title: string;
  abstract?: string;
  description?: string;
  category?: string;
  categorySlug?: string;
  subcategory?: string;
  branch?: string;
  degree?: string;
  projectType?: string;
  hardwareSoftware?: string;
  difficulty?: string;
  technologies?: string[];
  programmingLanguages?: string[];
  thumbnailUrl?: string;
  thumbnailAlt?: string;
  gallery?: { url: string; alt?: string; caption?: string }[];
  documentation?: ProjectDocument[];
  videoUrl?: string;
  demoUrl?: string;
  githubUrl?: string;
  modelUrl?: string;
  featured?: boolean;
  objectives?: string[];
  applications?: string[];
  components?: string[];
  tools?: string[];
  systemArchitecture?: string;
  workingPrinciple?: string;
  learningOutcomes?: string[];
  problemStatement?: string;
  proposedSolution?: string;
  features?: string[];
  modules?: string[];
  hardware?: string[];
  software?: string[];
  tags?: string[];
  relatedProjectIds?: (number | string)[];
  faqs?: { question: string; answer: string }[];
  status?: ProjectStatus;
  published?: boolean;
  publishedAt?: string;
  updatedAt?: string;
  seoTitle?: string;
  metaDescription?: string;
  canonicalUrl?: string;
};

export type Taxonomy = {
  id: number | string;
  slug: string;
  name: string;
  description?: string;
  imageUrl?: string;
  projectCount?: number;
};

export type Faq = { id?: number | string; question: string; answer: string };
export type Technology = { id?: number | string; name: string; slug?: string; description?: string };

export type SiteSettings = {
  companyName?: string;
  tagline?: string;
  email?: string;
  phone?: string;
  whatsapp?: string;
  address?: string;
  social?: { label: string; url: string }[];
  stats?: { label: string; value: string }[]; // only verified stats supplied by backend
  heroEyebrow?: string; heroTitle?: string; heroLead?: string; heroImage?: string;
  primaryCtaLabel?: string; primaryCtaUrl?: string; secondaryCtaLabel?: string; secondaryCtaUrl?: string;
  hours?: string; replyNote?: string; footerNote?: string;
};

/** Published, currently active website content managed in the admin (Website content). */
export type Announcement = { id: number; text: string; linkLabel?: string; linkUrl?: string; tone?: "info" | "offer" | "important" };
export type Promotion = { id: number; title: string; text?: string; image?: string; imageAlt?: string; linkLabel?: string; linkUrl?: string };
export type SiteContent = { settings: SiteSettings; announcements: Announcement[]; promotions: Promotion[] };

export type Article = {
  slug: string;
  title: string;
  excerpt?: string;
  body?: string;
  author?: string;
  publishedAt?: string;
  updatedAt?: string;
  imageUrl?: string;
};

export type PageContent = { slug: string; title: string; body: string; updatedAt?: string };

export type Testimonial = { id?: number | string; name: string; role?: string; quote: string };
