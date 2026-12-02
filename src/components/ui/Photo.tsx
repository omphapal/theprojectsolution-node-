import Image from "next/image";

/**
 * Local, license-tracked editorial photography fills brand/storytelling slots.
 * API project media takes precedence; stock photos are visibly marked as
 * illustrative and never presented as photographs of a specific TPS project.
 */
const CURATED: Record<string, string> = {
  "hero/industrial-robot": "/images/hero/robotics-lab.webp",
  "home/engineering-lab": "/images/domains/arduino-prototype.webp",
  "services/software-project-development": "/images/services/code-screen.webp",
  "services/ai-machine-learning-projects": "/images/services/compute-lab.webp",
  "services/android-mobile-applications": "/images/services/white-smartphone.webp",
  "services/python-java-projects": "/images/services/mobile-coding.webp",
  "services/iot-embedded-systems": "/images/domains/arduino-prototype.webp",
  "services/robotics-hardware-projects": "/images/hero/robotics-lab.webp",
  "services/documentation-simulation": "/images/resources/blueprint-drafting.webp",
  "services/custom-project-development": "/images/domains/circuit-board.webp",
  "domains/artificial-intelligence": "/images/domains/circuit-board.webp",
  "domains/robotics": "/images/hero/robotics-lab.webp",
  "domains/embedded-systems": "/images/domains/arduino-prototype.webp",
};

/** Use a relevant editorial photograph for a category; never imply it is a specific project build. */
export function projectPhotoSlot(category?: string) {
  const text = category?.toLowerCase() ?? "";
  if (/robot|automation/.test(text)) return "domains/robotics";
  if (/iot|embedded|arduino|raspberry|electronics|instrumentation|electrical/.test(text)) return "domains/embedded-systems";
  if (/ai|machine|data|computer|software|web/.test(text)) return "domains/artificial-intelligence";
  return "home/engineering-lab";
}

type Props = {
  slot?: string; // e.g. "hero/robotics-lab"
  src?: string | null; // remote or API-supplied url
  alt: string;
  subject?: string; // caption on placeholder
  className?: string;
  sizes?: string;
  eager?: boolean;
  ratio?: string; // tailwind aspect class
};

export default function Photo({ slot, src, alt, subject, className = "", sizes = "(min-width:1024px) 50vw, 100vw", eager, ratio = "aspect-[4/3]" }: Props) {
  const url = src || (slot ? CURATED[slot] : null);
  const illustrative = !src && !!slot && !!url;
  if (url) {
    const remote = url.startsWith("http");
    return (
      <div className={`relative overflow-hidden ${ratio} ${className}`}>
        {remote ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={url} alt={alt} loading={eager ? "eager" : "lazy"} fetchPriority={eager ? "high" : undefined} decoding="async" className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 group-hover:scale-[1.035]" />
        ) : (
          <Image src={url} alt={alt} fill sizes={sizes} loading={eager ? "eager" : "lazy"} fetchPriority={eager ? "high" : undefined} className="object-cover" />
        )}
        {illustrative && <span aria-hidden="true" className="absolute bottom-3 left-3 z-10 rounded-full border border-white/20 bg-ink/75 px-3 py-1.5 font-mono text-[0.58rem] uppercase tracking-[0.12em] text-white shadow-sm backdrop-blur-sm">Illustrative image</span>}
      </div>
    );
  }
  return (
    <div role="img" aria-label={alt} title={slot ? `Add a licensed photo at public/images/${slot}.jpg` : undefined} className={`blueprint relative overflow-hidden ${ratio} ${className}`}>
      <svg className="absolute inset-0 h-full w-full opacity-40" viewBox="0 0 400 300" preserveAspectRatio="xMidYMid slice" aria-hidden>
        <g fill="none" stroke="#fff" strokeOpacity=".5" strokeWidth="1">
          <circle cx="300" cy="90" r="46" />
          <circle cx="300" cy="90" r="22" />
          <path d="M40 220h140M40 220v-60M110 220v-30h70M200 40l80 40" />
          <rect x="60" y="70" width="90" height="56" rx="4" />
        </g>
      </svg>
      {subject && <span className="absolute bottom-3 left-4 font-mono text-[0.68rem] uppercase tracking-[0.14em] text-white/70">{subject}</span>}
    </div>
  );
}
