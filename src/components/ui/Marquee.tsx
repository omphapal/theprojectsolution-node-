export default function Marquee({ items }: { items: string[] }) {
  const row = [...items, ...items];
  return (
    <div className="marquee overflow-hidden border-y hairline bg-ivory py-5" aria-label="Technologies we work with" role="region">
      <ul className="marquee-track flex gap-12 pr-12">
        {row.map((t, i) => (
          <li key={`${t}-${i}`} aria-hidden={i >= items.length} className="flex items-center gap-12 whitespace-nowrap text-lg font-medium tracking-tight text-ink/80">
            {t}
            <span className="h-1.5 w-1.5 rounded-full bg-signal" aria-hidden />
          </li>
        ))}
      </ul>
    </div>
  );
}
