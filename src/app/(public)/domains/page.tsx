import { TaxonomyIndex } from "@/components/projects/TaxonomyPages";
import { E } from "@/lib/api/endpoints";
import { meta } from "@/lib/seo";

export const metadata = meta({ title: "Project Domains", description: "Explore engineering project domains: AI/ML, Python, Android, IoT, robotics, embedded systems and more.", path: "/domains" });
export default function Page() { return <TaxonomyIndex kind={{ base: "domains", path: E.domains, label: "Domains", filter: "category" }} />; }
