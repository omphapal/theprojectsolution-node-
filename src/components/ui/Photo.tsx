import Image from "next/image";

/**
 * Renders a real image supplied by the API (project, article or admin media).
 * There are no stock fallbacks: when no image exists, callers render ProjectArt or text.
 */
type Props = { src?: string | null; alt: string; className?: string; sizes?: string; eager?: boolean; ratio?: string };

export default function Photo({ src, alt, className = "", sizes = "(min-width:1024px) 50vw, 100vw", eager, ratio = "aspect-[4/3]" }: Props) {
  if (!src) return null;
  const remote = /^https?:\/\//.test(src);
  return (
    <div className={`relative overflow-hidden ${ratio} ${className}`}>
      {remote ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt={alt} loading={eager ? "eager" : "lazy"} fetchPriority={eager ? "high" : undefined} decoding="async" className="absolute inset-0 h-full w-full object-cover" />
      ) : (
        <Image src={src} alt={alt} fill sizes={sizes} loading={eager ? "eager" : "lazy"} fetchPriority={eager ? "high" : undefined} className="object-cover" />
      )}
    </div>
  );
}

