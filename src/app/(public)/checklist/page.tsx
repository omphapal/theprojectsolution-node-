import { Breadcrumbs, PageHero } from "@/components/ui/Bits";
import Checklist from "@/components/learn/Checklist";
import { meta } from "@/lib/seo";

export const metadata = meta({
  title: "Final-Year Project Preparation Checklist",
  description: "Track your final-year project from topic selection to viva: abstract, requirements, design, development, database, testing, report, PPT, demo and viva preparation.",
  path: "/checklist",
});

export default function ChecklistPage() {
  return (
    <>
      <Breadcrumbs items={[{ name: "Learning Hub", path: "/learn" }, { name: "Checklist", path: "/checklist" }]} />
      <PageHero eyebrow="Preparation checklist" title="Twelve stages. Tick them off as you go." lead="A practical tracker for the whole project year. Each stage links to the guide that helps with it." />
      <div className="container-x pb-10"><Checklist /></div>
    </>
  );
}
