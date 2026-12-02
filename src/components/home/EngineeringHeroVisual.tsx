import Photo from "@/components/ui/Photo";

/** An illustrative engineering workspace layered over a credited editorial photo. */
export default function EngineeringHeroVisual() {
  return (
    <figure className="hero-visual group relative isolate min-h-[24rem] overflow-hidden rounded-[1.35rem] sm:min-h-[31rem] lg:min-h-[38rem]">
      <Photo slot="hero/industrial-robot" alt="Illustrative stock photograph of a blue industrial robotic arm on an automated production line; not a TPS project photograph" subject="Illustrative industrial robotics" eager sizes="(min-width:1024px) 50vw, 100vw" ratio="h-full min-h-[24rem] sm:min-h-[31rem] lg:min-h-[38rem]" className="hero-photo" />
      <div className="hero-visual-shade absolute inset-0" aria-hidden />

      <div className="absolute inset-0 flex items-start justify-between gap-3 p-4 sm:p-6">
        <div className="hero-panel max-w-[15rem] rounded-xl border border-white/20 bg-navy/85 p-4 text-white shadow-xl backdrop-blur-md sm:max-w-[18rem] sm:p-5">
          <p className="font-mono text-[0.58rem] tracking-[0.15em] text-white/55">ILLUSTRATIVE WORKSPACE · 01</p>
          <p className="mt-2 text-sm font-medium">A project takes more than a title.</p>
          <div className="mt-4 rounded-lg border border-white/10 bg-black/25 p-3 font-mono text-[0.62rem] leading-relaxed text-white/75 sm:text-xs">
            <p><span className="text-signal-vivid">01</span> &nbsp;understand(topic)</p>
            <p><span className="text-signal-vivid">02</span> &nbsp;map(requirements)</p>
            <p><span className="text-signal-vivid">03</span> &nbsp;plan(implementation)</p>
          </div>
        </div>

        <div className="hero-panel hero-panel-delay hidden w-[10rem] rounded-xl border border-white/20 bg-paper/90 p-4 text-ink shadow-xl backdrop-blur-md sm:block sm:w-[12rem] sm:p-5">
          <p className="font-mono text-[0.58rem] tracking-[0.15em] text-slate-soft">SYSTEM MAP · ILLUSTRATIVE</p>
          <div className="mt-4 space-y-2 text-xs font-medium">
            <div className="rounded-md border hairline bg-white px-3 py-2">Topic &amp; scope</div>
            <div className="mx-auto h-3 w-px bg-cobalt/40" aria-hidden />
            <div className="rounded-md border border-cobalt/20 bg-cobalt/5 px-3 py-2 text-cobalt">Design &amp; build</div>
            <div className="mx-auto h-3 w-px bg-cobalt/40" aria-hidden />
            <div className="rounded-md border hairline bg-white px-3 py-2">Test &amp; explain</div>
          </div>
        </div>
      </div>

      <figcaption className="absolute inset-x-4 bottom-4 flex items-center justify-between gap-4 rounded-xl border border-white/20 bg-navy/85 p-4 text-white shadow-xl backdrop-blur-md sm:inset-x-6 sm:bottom-6 sm:p-5">
        <div><p className="font-mono text-[0.58rem] tracking-[0.16em] text-white/55">PROJECT SOLUTION</p><p className="mt-1 text-sm font-medium sm:text-base">Discover. Understand. Build with guidance.</p></div>
        <span className="hidden shrink-0 items-center gap-1.5 font-mono text-[0.6rem] uppercase tracking-wide text-white/60 md:flex"><span className="h-1.5 w-1.5 rounded-full bg-signal-vivid" /> Topic <span aria-hidden>→</span> Prototype <span aria-hidden>→</span> Explanation</span>
      </figcaption>
    </figure>
  );
}
