"use client";
import { useEffect, useState } from "react";

/**
 * Soft page transition for client-side navigation.
 *
 * The first render (server HTML and its hydration) never animates, so markup is identical on both sides and the
 * first paint is not delayed. After that, each route change remounts this template and fades the new page in.
 * Opacity only: a transform would turn this wrapper into the containing block for fixed elements on the page.
 */
let hasNavigated = false;

export default function PublicTemplate({ children }: { children: React.ReactNode }) {
  const [animate] = useState(() => hasNavigated);
  useEffect(() => { hasNavigated = true; }, []);
  return <div className={animate ? "page-enter" : undefined}>{children}</div>;
}
