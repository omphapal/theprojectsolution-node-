import {
  Atom, Blocks, BrainCircuit, Braces, ChartColumn, CircuitBoard, Coffee, Cpu, Database, Eye, Flame, Gauge, Globe, Leaf,
  MessageSquareText, Microchip, Network, Server, Smartphone, SquareTerminal, Webhook, Wifi, Workflow, Boxes, Code,
  type LucideIcon,
} from "lucide-react";
import type { TechGroup } from "@/lib/tech";

/** Muted group colours (same family as the track colours); used for dots, rims and icon tiles. */
export const GROUP_COLOR: Record<TechGroup, string> = {
  Languages: "#3f5f86", Mobile: "#4a7a5c", Web: "#2f7272", "AI & Data": "#6b2e93", "Hardware & IoT": "#b07a2e", Databases: "#8a5a4a", Blockchain: "#5f5b91",
};

export const GROUP_ICON: Record<TechGroup, LucideIcon> = {
  Languages: Braces, Mobile: Smartphone, Web: Globe, "AI & Data": BrainCircuit, "Hardware & IoT": Cpu, Databases: Database, Blockchain: Blocks,
};

/** One-line description per group, shown under each explorer section heading. */
export const GROUP_BLURB: Record<TechGroup, string> = {
  Languages: "The programming languages most final-year projects are written in.",
  Mobile: "Build Android apps and connect them to a cloud backend.",
  Web: "Websites, web apps and the servers and APIs behind them.",
  "AI & Data": "Machine learning, computer vision, language and data analysis.",
  "Hardware & IoT": "Boards, sensors and dashboards for projects you can hold.",
  Databases: "Store, query and design the data your project depends on.",
  Blockchain: "Smart contracts and decentralised applications.",
};

const ICON: Record<string, LucideIcon> = {
  python: SquareTerminal, java: Coffee, kotlin: Code, javascript: Braces, cpp: Microchip,
  android: Smartphone, firebase: Flame,
  php: Server, react: Atom, nodejs: Webhook, django: Workflow, flask: Globe,
  "machine-learning": BrainCircuit, "deep-learning": Network, opencv: Eye, nlp: MessageSquareText, "data-analysis": ChartColumn,
  arduino: CircuitBoard, esp32: Wifi, sensors: Gauge, "raspberry-pi": Cpu, "iot-platforms": Leaf,
  mysql: Database, mongodb: Boxes, blockchain: Blocks,
};

export const techIcon = (slug: string, group: TechGroup): LucideIcon => ICON[slug] ?? GROUP_ICON[group];

export const groupId = (g: string) => g.replace(/\W+/g, "-").toLowerCase();
