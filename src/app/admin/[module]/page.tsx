"use client";
import { use } from "react";
import { notFound } from "next/navigation";
import DataTable from "@/components/admin/DataTable";
import ProjectManager from "@/components/admin/ProjectManager";
import { ADMIN_MODULES } from "@/components/admin/modules";

export default function AdminModulePage({ params }: { params: Promise<{ module: string }> }) {
  const { module } = use(params);
  const mod = ADMIN_MODULES.find((m) => m.slug === module);
  if (!mod) notFound();
  if (mod.slug === "projects") return <ProjectManager />;
  return <DataTable mod={mod} />;
}
