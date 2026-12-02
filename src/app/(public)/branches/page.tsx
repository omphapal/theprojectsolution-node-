import { TaxonomyIndex } from "@/components/projects/TaxonomyPages";
import { E } from "@/lib/api/endpoints";
import { meta } from "@/lib/seo";

export const metadata = meta({ title: "Engineering Branches", description: "Find projects for Computer/IT, Electronics, Electrical, Instrumentation and other engineering branches.", path: "/branches" });
export default function Page() { return <TaxonomyIndex kind={{ base: "branches", path: E.branches, label: "Branches", filter: "branch" }} />; }
