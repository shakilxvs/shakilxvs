/**
 * Library block styles, emitted per block type only on pages that use that block. React hoists
 * each <style href precedence> into <head> once, so built-in pages (which use none) carry nothing
 * and custom pages need no extra stylesheet request. Built only from the site tokens.
 */
const CSS = {
  title: ".cms-title{margin:0 0 28px}",
  prose: ".cms-prose{max-width:68ch;font-size:18px}.cms-wide{max-width:none}.cms-prose h2{font:700 clamp(28px, 3vw, 40px) / 1.1 var(--font-display);letter-spacing:-0.03em;margin:1.6em 0 0.5em}.cms-prose h3{font:700 22px/1.25 var(--font-display);margin:1.4em 0 0.4em}.cms-prose :first-child{margin-top:0}.cms-prose blockquote{margin:1.4em 0;padding-left:20px;border-left:3px solid var(--accent);color:var(--ink2)}.cms-prose ul,.cms-prose ol{margin:0 0 1em;padding-left:22px}.cms-prose ul{list-style:disc}.cms-prose ol{list-style:decimal}.cms-prose li+li{margin-top:8px}.cms-prose li::marker{color:var(--accent)}",
  img: ".cms-img{width:100%;height:auto;display:block;border-radius:var(--r3)}",
  split: ".cms-split{display:grid;grid-template-columns:1fr 1fr;gap:clamp(28px, 5vw, 72px);align-items:center}.cms-split[data-side=\"right\"] > :first-child{order:2}@media (max-width:760px){.cms-split{grid-template-columns:1fr}.cms-split[data-side=\"right\"] > :first-child{order:0}}",
  grid: ".cms-grid{display:grid;grid-template-columns:repeat(var(--cols, 3), 1fr);gap:16px;list-style:none;margin:0;padding:0}.cms-grid figure{margin:0}.cms-grid figcaption{margin-top:8px;font-size:15px;color:var(--ink2)}@media (max-width:760px){.cms-grid{grid-template-columns:repeat(2, 1fr)}}",
  faq: ".cms-faq{border-top:1px solid var(--line);max-width:880px}.cms-faq details{border-bottom:1px solid var(--line);padding:4px 0}.cms-faq summary{cursor:pointer;padding:18px 0;font:700 20px/1.3 var(--font-display);list-style-position:outside}.cms-faq details > div{padding:0 0 18px;color:var(--ink2)}",
  stats: ".cms-stats{display:grid;grid-template-columns:repeat(auto-fit, minmax(180px, 1fr));gap:28px;list-style:none;margin:0;padding:0}.cms-stats li{padding-top:20px;border-top:2px solid var(--ink)}.cms-stats strong{display:block;font:700 clamp(44px, 5vw, 72px) / 1 var(--font-display);letter-spacing:-0.04em;color:var(--accent)}",
  logos: ".cms-logos{display:flex;flex-wrap:wrap;align-items:center;gap:28px 48px;list-style:none;margin:0;padding:0}.cms-logos img{height:40px;width:auto;display:block}",
  quotes: ".cms-quotes{display:grid;grid-template-columns:repeat(auto-fit, minmax(280px, 1fr));gap:20px;list-style:none;margin:0;padding:0}.cms-quotes figure{margin:0;height:100%;padding:30px;border-radius:var(--r3);background:var(--surface);box-shadow:inset 0 0 0 1px var(--line);display:flex;flex-direction:column;gap:20px}.cms-quotes blockquote{margin:0;font-size:19px}.cms-who{display:flex;align-items:center;gap:12px;color:var(--ink2)}.cms-who img{border-radius:50%}",
  carousel:
    ".cms-car-head{display:flex;align-items:flex-end;justify-content:space-between;gap:20px;margin:0 0 28px}.cms-car-head .cms-title{margin:0}.cms-car-nav{display:flex;gap:8px;margin-left:auto}.cms-car-nav .btn{min-width:52px;padding:0 16px}.cms-car{display:grid;grid-auto-flow:column;grid-auto-columns:min(560px, 86%);gap:20px;overflow-x:auto;scroll-snap-type:x mandatory;scrollbar-width:none;list-style:none;margin:0;padding:2px 2px 8px}.cms-car::-webkit-scrollbar{display:none}.cms-car > li{scroll-snap-align:start}.cms-car:focus-visible{outline:2px solid var(--accent);outline-offset:4px}",
  quoteMeta:
    ".cms-src{color:var(--ink2);font-size:15px;text-decoration:underline;text-underline-offset:3px}.cms-stars{color:var(--accent);letter-spacing:2px;font-size:15px}",
  frame: ".cms-frame{width:100%;border:0;border-radius:var(--r3);display:block;background:var(--bg2)}",
  space: ".cms-space-s{height:24px}.cms-space-m{height:64px}.cms-space-l{height:128px}",
} as const;

export type BlockStyleKey = keyof typeof CSS;

export function BlockStyles({ use }: { use: BlockStyleKey[] }) {
  return use.map((k) => (
    <style key={k} href={`cms-${k}`} precedence="cms">
      {CSS[k]}
    </style>
  ));
}
