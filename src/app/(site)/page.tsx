import Link from "next/link";
import { Mark } from "@/components/brand/logo";

const PRACTICES = [
  ["Product Engineering", "var(--p1)"],
  ["Commerce Engineering", "var(--p2)"],
  ["Websites & Platforms", "var(--p3)"],
  ["AI & Automation", "var(--p4)"],
  ["Growth Marketing", "var(--p5)"],
  ["Creative Studio", "var(--p6)"],
] as const;

const SWATCHES = [
  ["--bg", "Page"],
  ["--bg2", "Soft band"],
  ["--surface", "Cards"],
  ["--ink", "Ink"],
  ["--accent", "Action"],
  ["--lilac", "Lilac"],
] as const;

/**
 * Phase 3 placeholder home: proves tokens, type, theme and the brand mark.
 * The real home page is built in Phase 4.
 */
export default function Home() {
  return (
    <>
      <section className="sec bgp">
        <div className="w grid items-end gap-14 min-[1000px]:grid-cols-[1.4fr_1fr]">
          <div className="flex flex-col items-start gap-7">
            <span className="tag">Foundation preview</span>
            <h1 className="h1">
              <span className="lnw">
                <span className="ln">We design,</span>
              </span>
              <span className="lnw">
                <span className="ln">build and grow</span>
              </span>
              <span className="lnw">
                <span className="ln">products.</span>
              </span>
            </h1>
            <p className="lead">A product and technology studio. The full site arrives in the next phase.</p>
            <span className="tag">Draft copy for Shakil to edit</span>
            <div className="flex flex-wrap gap-3">
              <Link href="/start" className="btn bp">
                Start a project
              </Link>
              <Link href="/work" className="btn bs">
                See our work
              </Link>
            </div>
          </div>
          <div className="pastel rise flex aspect-square items-center justify-center rounded-r4" style={{ "--pc": "var(--p1)" } as React.CSSProperties}>
            <Mark size={220} className="text-ink" title="shakilxvs mark" />
          </div>
        </div>
      </section>

      <section className="sec bg-bg2">
        <div className="w flex flex-col gap-14 max-[760px]:gap-8">
          <div className="grid items-end gap-x-16 gap-y-6 min-[1000px]:grid-cols-[1.1fr_1fr]">
            <h2 className="h2">Six practices</h2>
            <p className="lead">Each practice keeps its pastel tile in light and dark.</p>
          </div>
          <ul className="m-0 grid list-none grid-cols-3 gap-5 p-0 max-[1000px]:grid-cols-2 max-[560px]:grid-cols-1">
            {PRACTICES.map(([name, pc]) => (
              <li key={name} className="pastel lift rounded-r3 p-8 max-[760px]:p-6" style={{ "--pc": pc } as React.CSSProperties}>
                <h3 className="h3">{name}</h3>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="sec bgp">
        <div className="w flex flex-col gap-14 max-[760px]:gap-8">
          <h2 className="h2">Tokens</h2>
          <ul className="m-0 grid list-none grid-cols-6 gap-4 p-0 max-[1000px]:grid-cols-3 max-[560px]:grid-cols-2">
            {SWATCHES.map(([token, label]) => (
              <li key={token} className="flex flex-col gap-2">
                <span className="block h-24 rounded-r2 border border-line" style={{ background: `var(${token})` }} />
                <span className="text-[15px] font-semibold">{label}</span>
                <code className="text-sm text-ink3">{token}</code>
              </li>
            ))}
          </ul>
        </div>
      </section>
    </>
  );
}
