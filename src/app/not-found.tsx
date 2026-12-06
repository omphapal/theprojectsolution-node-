import Link from "next/link";

export default function NotFound() {
  return (
    <main id="main" className="container-x grid min-h-dvh place-content-center py-24 text-center">
      <p className="t-meta text-plum">404 · page not found</p>
      <h1 className="t-display mt-4 !text-[clamp(2.4rem,7vw,5rem)]">This page isn&rsquo;t in the notebook.</h1>
      <p className="t-lead mx-auto mt-5">The link may be old or mistyped. These will get you back on track:</p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <Link href="/projects" className="btn btn-primary">Explore projects</Link>
        <Link href="/custom-project" className="btn btn-ghost">Customize My Project</Link>
        <Link href="/" className="btn btn-ghost">Home</Link>
      </div>
    </main>
  );
}
