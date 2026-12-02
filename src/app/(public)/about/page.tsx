import ContentPage from "@/components/ui/ContentPage";
import { meta } from "@/lib/seo";
export const metadata = meta({ title: "About The Project Solution", description: "Learn about The Project Solution and how we support engineering students with project guidance.", path: "/about" });
export default function Page() { return <ContentPage slug="about" title="About" path="/about" eyebrow="About us" />; }
