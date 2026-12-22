"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { QrCode } from "@/components/auth/qr-code";
import { checkUsernameAction, savePortfolio, type UsernameStatus } from "@/modules/portfolio/actions";
import {
  CONTACT_KINDS,
  newItemId,
  portfolioDataSchema,
  PRESETS,
  SECTION_LABELS,
  type FeaturedItem,
  type PortfolioData,
  type PortfolioLink,
} from "@/modules/portfolio/data";
import { detectPlatform, PlatformIcon } from "@/modules/portfolio/icons";
import type { FeaturedProject, PortfolioProfile, StatsSummary } from "@/modules/portfolio/queries";
import { FONT_LABELS, PRESET_INFO, resolveTheme, themeWarnings } from "@/modules/portfolio/theme";
import { checkUsername, normalizeUsername } from "@/modules/portfolio/username";
import { PortfolioView } from "@/modules/portfolio/view";
import { fromLocalInput, ImageField, Sortable, toLocalInput } from "./fields";
import s from "./editor.module.css";

export type EditorProps = {
  initial: PortfolioData;
  username: string;
  saved: boolean;
  /** The owner with no saved page yet: it is live already, made from their team profile. */
  defaultLive: boolean;
  published: boolean;
  disabled: string | null;
  uploads: boolean;
  projects: FeaturedProject[];
  stats: StatsSummary | null;
  /** "https://<name>.shakilxvs.com" style address for a username (shown and shared). */
  publicBase: string;
  /** Where this deployment serves the page ("/u/<name>" off production). */
  openBase: string;
  siteOrigin: string;
  teamHandle: string | null;
  /** The approved team profile's skills, experience and projects (null: nothing, or not listed). */
  profile: PortfolioProfile | null;
};

const CONTACT_TEXT: Record<(typeof CONTACT_KINDS)[number], string> = { none: "No button", email: "Email", whatsapp: "WhatsApp", booking: "Booking link" };
const urlFor = (base: string, name: string) => base.replace("{u}", name);

function Section({ id, title, intro, children }: { id: string; title: string; intro?: string; children: React.ReactNode }) {
  return (
    <section className={s.section} aria-labelledby={`${id}-h`}>
      <header>
        <h2 id={`${id}-h`}>{title}</h2>
        {intro ? <p>{intro}</p> : null}
      </header>
      {children}
    </section>
  );
}

function Count({ value, max }: { value: string; max: number }) {
  return (
    <span className={s.count} data-over={value.length > max ? "" : undefined}>
      {value.length}/{max}
    </span>
  );
}

export function PortfolioEditor(props: EditorProps) {
  const [data, setData] = useState<PortfolioData>(props.initial);
  const [username, setUsername] = useState(props.username);
  const [published, setPublished] = useState(props.published);
  const [savedName, setSavedName] = useState(props.saved || props.defaultLive ? props.username : null);
  const [dirty, setDirty] = useState(!(props.saved || props.defaultLive));
  const [fromProfile, setFromProfile] = useState(props.defaultLive);
  const [remoteCheck, setRemoteCheck] = useState<UsernameStatus | null>(null);
  const [banner, setBanner] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const [scheme, setScheme] = useState<"light" | "dark">("light");
  const [sheet, setSheet] = useState(false);
  const [pending, start] = useTransition();
  const bannerRef = useRef<HTMLDivElement>(null);

  const set = <K extends keyof PortfolioData>(k: K, v: PortfolioData[K]) => {
    setData((d) => ({ ...d, [k]: v }));
    setDirty(true);
  };
  const setTheme = (patch: Partial<PortfolioData["theme"]>) => set("theme", { ...data.theme, ...patch });

  // Live username check. Format rules run locally as they type; availability on the server (debounced).
  const typedName = normalizeUsername(username);
  const localCheck = useMemo<UsernameStatus | null>(() => {
    const rule = checkUsername(typedName);
    if (!rule.ok) return { ok: false, username: typedName, message: rule.message };
    if (typedName === savedName) return { ok: true, username: typedName, message: "This is your address." };
    return null;
  }, [typedName, savedName]);
  useEffect(() => {
    if (localCheck) return;
    const t = setTimeout(() => {
      checkUsernameAction(typedName).then(setRemoteCheck, () => setRemoteCheck(null));
    }, 400);
    return () => clearTimeout(t);
  }, [typedName, localCheck]);
  const check = localCheck ?? (remoteCheck?.username === typedName ? remoteCheck : null);

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  useEffect(() => {
    document.body.style.overflow = sheet ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [sheet]);

  const projectMap = useMemo(() => Object.fromEntries(props.projects.map((p) => [p.slug, p])), [props.projects]);
  const name = normalizeUsername(username);
  const warnings = themeWarnings(data.theme);
  const theme = resolveTheme(data.theme);

  function save(intent: "save" | "publish" | "unpublish") {
    const local = portfolioDataSchema.safeParse(data);
    if (!local.success) {
      setBanner({ tone: "error", text: local.error.issues[0]?.message ?? "Some fields need a look." });
      bannerRef.current?.focus();
      return;
    }
    start(async () => {
      const r = await savePortfolio({ username: name, data: local.data, intent });
      if (r.status === "ok") {
        setPublished(r.published);
        setSavedName(r.username);
        setUsername(r.username);
        setDirty(false);
        setFromProfile(false);
        setBanner({ tone: "ok", text: r.message });
      } else {
        setBanner({ tone: "error", text: r.message });
      }
      bannerRef.current?.focus();
    });
  }

  // ---- links
  const updateLink = (id: string, patch: Partial<PortfolioLink>) => set("links", data.links.map((l) => (l.id === id ? { ...l, ...patch } : l)));
  const addLink = () => set("links", [...data.links, { id: newItemId(), label: "", url: "https://", thumb: null, hidden: false, startsAt: null, endsAt: null }]);

  // ---- featured
  const pickedProjects = new Set(data.featured.flatMap((f) => (f.kind === "project" ? [f.slug] : [])));
  const toggleProject = (slug: string) =>
    set(
      "featured",
      pickedProjects.has(slug) ? data.featured.filter((f) => !(f.kind === "project" && f.slug === slug)) : [...data.featured, { id: newItemId(), kind: "project", slug }],
    );
  const updateCustom = (id: string, patch: Partial<Extract<FeaturedItem, { kind: "custom" }>>) =>
    set("featured", data.featured.map((f) => (f.id === id && f.kind === "custom" ? { ...f, ...patch } : f)));

  const liveUrl = savedName ? urlFor(props.publicBase, savedName) : null;
  const openUrl = savedName ? urlFor(props.openBase, savedName) : null;
  const status = props.disabled ? "off" : published ? "live" : "draft";

  const preview = (
    <PortfolioView
      data={data}
      username={name || "you"}
      projects={projectMap}
      profile={data.showProfile ? props.profile : null}
      teamHref={data.teamLink && props.teamHandle ? `${props.siteOrigin}/team/${props.teamHandle}` : null}
      vcardHref="#"
      siteOrigin={props.siteOrigin}
      preview={{ scheme: theme.scheme === "auto" ? scheme : theme.scheme }}
    />
  );

  return (
    <div className={s.wrap}>
      <div className={s.top}>
        <div>
          <h1 className={s.title}>My portfolio</h1>
          <p className={s.address}>
            <span className={s.status} data-status={status}>
              {status === "off" ? "Turned off" : status === "live" ? "Live" : "Draft"}
            </span>
            {liveUrl && status === "live" ? (
              <a href={openUrl ?? liveUrl} target="_blank" rel="noopener noreferrer">
                {liveUrl.replace("https://", "")}
              </a>
            ) : (
              <span>{`${name || "you"}.shakilxvs.com`}</span>
            )}
            {dirty ? <span className={s.unsaved}>Unsaved changes</span> : null}
          </p>
        </div>
        <div className={s.topActions}>
          <button type="button" className="btn bs" disabled={pending} onClick={() => save("save")}>
            {pending ? "Saving…" : "Save"}
          </button>
          {published ? (
            <button type="button" className="btn bs" disabled={pending || Boolean(props.disabled)} onClick={() => save("unpublish")}>
              Unpublish
            </button>
          ) : (
            <button type="button" className="btn bp" disabled={pending || Boolean(props.disabled)} onClick={() => save("publish")}>
              Publish
            </button>
          )}
        </div>
      </div>

      <div ref={bannerRef} tabIndex={-1} role={banner?.tone === "error" ? "alert" : "status"} className={s.bannerSlot}>
        {props.disabled ? (
          <p className={s.banner} data-tone="error">
            The studio turned this page off{props.disabled !== "-" ? `: ${props.disabled}` : "."} Ask the owner to turn it back on.
          </p>
        ) : null}
        {fromProfile && !banner ? (
          <p className={s.banner} data-tone="ok">
            Your page is live, made from your studio profile. Change anything and save to make it yours.
          </p>
        ) : null}
        {banner ? (
          <p className={s.banner} data-tone={banner.tone}>
            {banner.text}
          </p>
        ) : null}
      </div>

      <div className={s.grid}>
        <div className={s.form}>
          <Section id="address" title="Address" intro="Your page lives on its own subdomain. Pick something short you'll be happy to print.">
            <label className={s.field}>
              <span>Username</span>
              <span className={s.suffixed}>
                <input
                  className="input"
                  value={username}
                  onChange={(e) => {
                    setUsername(e.target.value.toLowerCase());
                    setDirty(true);
                  }}
                  maxLength={30}
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  aria-describedby="username-check"
                  aria-invalid={check && !check.ok ? true : undefined}
                />
                <span aria-hidden="true">.shakilxvs.com</span>
              </span>
              <span id="username-check" className={s.hint} data-tone={check ? (check.ok ? "ok" : "error") : undefined} role="status">
                {check ? check.message : "Checking…"}
              </span>
            </label>
          </Section>

          <Section id="profile" title="Profile">
            <ImageField label="Photo" value={data.avatar} onChange={(v) => set("avatar", v)} uploads={props.uploads} hint="Square works best." />
            <ImageField label="Cover image (optional)" value={data.cover} onChange={(v) => set("cover", v)} uploads={props.uploads} shape="wide" hint="Wide images work best, about 2:1." />
            <label className={s.field}>
              <span>Name</span>
              <input className="input" value={data.name} maxLength={80} onChange={(e) => set("name", e.target.value)} />
            </label>
            <div className={s.two}>
              <label className={s.field}>
                <span>Title</span>
                <input className="input" value={data.title} maxLength={80} placeholder="Product designer" onChange={(e) => set("title", e.target.value)} />
              </label>
              <label className={s.field}>
                <span>Location</span>
                <input className="input" value={data.location} maxLength={60} placeholder="Dhaka" onChange={(e) => set("location", e.target.value)} />
              </label>
            </div>
            <label className={s.field}>
              <span>
                Short bio <Count value={data.bio} max={280} />
              </span>
              <textarea className="input" rows={3} value={data.bio} maxLength={300} onChange={(e) => set("bio", e.target.value)} />
            </label>
          </Section>

          <Section id="contact" title="Contact button" intro="One clear way to reach you, right under your bio.">
            <div className={s.chips} role="radiogroup" aria-label="Contact by">
              {CONTACT_KINDS.map((k) => (
                <label key={k} className={s.chip}>
                  <input type="radio" name="contact-kind" checked={data.contact.kind === k} onChange={() => set("contact", { ...data.contact, kind: k })} />
                  <span>{CONTACT_TEXT[k]}</span>
                </label>
              ))}
            </div>
            {data.contact.kind !== "none" ? (
              <div className={s.two}>
                <label className={s.field}>
                  <span>{data.contact.kind === "email" ? "Email address" : data.contact.kind === "whatsapp" ? "WhatsApp number" : "Booking page"}</span>
                  <input
                    className="input"
                    value={data.contact.value}
                    inputMode={data.contact.kind === "email" ? "email" : data.contact.kind === "whatsapp" ? "tel" : "url"}
                    placeholder={data.contact.kind === "email" ? "you@example.com" : data.contact.kind === "whatsapp" ? "+880 1…" : "https://cal.com/you"}
                    onChange={(e) => set("contact", { ...data.contact, value: e.target.value })}
                  />
                </label>
                <label className={s.field}>
                  <span>Button text (optional)</span>
                  <input className="input" value={data.contact.label} maxLength={40} placeholder="Email me" onChange={(e) => set("contact", { ...data.contact, label: e.target.value })} />
                </label>
              </div>
            ) : null}
            <label className={s.check}>
              <input type="checkbox" checked={data.vcard} onChange={(e) => set("vcard", e.target.checked)} />
              Show a &ldquo;Save contact&rdquo; button (downloads a contact card)
            </label>
          </Section>

          <Section id="links" title="Links" intro="Drag to reorder. Icons come from the address.">
            {data.links.length ? (
              <Sortable
                items={data.links}
                onChange={(next) => set("links", next)}
                label={(l) => l.label || "link"}
                render={(l) => {
                  const p = detectPlatform(l.url);
                  return (
                    <div className={s.item} data-hidden={l.hidden ? "" : undefined}>
                      <div className={s.itemHead}>
                        <span className={s.itemIcon} title={p.name}>
                          <PlatformIcon k={p.key} size={18} />
                        </span>
                        <input className="input" aria-label="Link title" placeholder="Title" value={l.label} maxLength={80} onChange={(e) => updateLink(l.id, { label: e.target.value })} />
                      </div>
                      <input className="input" aria-label={`Address for ${l.label || "link"}`} placeholder="https://" value={l.url} inputMode="url" onChange={(e) => updateLink(l.id, { url: e.target.value.trim() })} />
                      <details className={s.more}>
                        <summary>Thumbnail and schedule</summary>
                        <ImageField label="Thumbnail" value={l.thumb} onChange={(v) => updateLink(l.id, { thumb: v })} uploads={props.uploads} shape="small" withAlt={false} />
                        <div className={s.two}>
                          <label className={s.field}>
                            <span>Show from</span>
                            <input className="input" type="datetime-local" value={toLocalInput(l.startsAt)} onChange={(e) => updateLink(l.id, { startsAt: fromLocalInput(e.target.value) })} />
                          </label>
                          <label className={s.field}>
                            <span>Hide after</span>
                            <input className="input" type="datetime-local" value={toLocalInput(l.endsAt)} onChange={(e) => updateLink(l.id, { endsAt: fromLocalInput(e.target.value) })} />
                          </label>
                        </div>
                        <span className={s.hint}>Scheduled links appear and disappear within five minutes of the time.</span>
                      </details>
                      <div className={s.itemFoot}>
                        <label className={s.check}>
                          <input type="checkbox" checked={!l.hidden} onChange={(e) => updateLink(l.id, { hidden: !e.target.checked })} />
                          Visible
                        </label>
                        {props.stats ? <span className={s.hint}>{props.stats.byLink[l.id] ?? 0} clicks in 30 days</span> : null}
                        <button type="button" className={s.remove} onClick={() => set("links", data.links.filter((x) => x.id !== l.id))}>
                          Remove
                        </button>
                      </div>
                    </div>
                  );
                }}
              />
            ) : (
              <p className={s.empty}>No links yet. Add your work, your shop, your latest talk.</p>
            )}
            <button type="button" className="btn bs" onClick={addLink} disabled={data.links.length >= 50}>
              Add link
            </button>
          </Section>

          <Section id="social" title="Social profiles" intro="Shown as a row of icons.">
            <ul className={s.socialList}>
              {data.socials.map((x) => {
                const p = detectPlatform(x.url);
                return (
                  <li key={x.id}>
                    <span className={s.itemIcon} title={p.name}>
                      <PlatformIcon k={p.key} size={18} />
                    </span>
                    <input
                      className="input"
                      aria-label={`${p.name} address`}
                      value={x.url}
                      inputMode="url"
                      placeholder="https://instagram.com/you"
                      onChange={(e) => set("socials", data.socials.map((y) => (y.id === x.id ? { ...y, url: e.target.value.trim() } : y)))}
                    />
                    <button type="button" className={s.remove} aria-label={`Remove ${p.name}`} onClick={() => set("socials", data.socials.filter((y) => y.id !== x.id))}>
                      Remove
                    </button>
                  </li>
                );
              })}
            </ul>
            <button type="button" className="btn bs" disabled={data.socials.length >= 12} onClick={() => set("socials", [...data.socials, { id: newItemId(), url: "https://" }])}>
              Add profile
            </button>
          </Section>

          <Section id="work" title="Selected work" intro="Pick studio case studies you worked on, or add your own pieces. Up to 8.">
            {props.projects.length ? (
              <fieldset className={s.picker}>
                <legend>Studio case studies</legend>
                {props.projects.map((p) => (
                  <label key={p.slug} className={s.check}>
                    <input type="checkbox" checked={pickedProjects.has(p.slug)} disabled={!pickedProjects.has(p.slug) && data.featured.length >= 8} onChange={() => toggleProject(p.slug)} />
                    {p.title}
                  </label>
                ))}
              </fieldset>
            ) : null}
            {data.featured.some((f) => f.kind === "custom") || data.featured.length ? (
              <Sortable
                items={data.featured}
                onChange={(next) => set("featured", next)}
                label={(f) => (f.kind === "project" ? (projectMap[f.slug]?.title ?? f.slug) : f.title || "work")}
                render={(f) =>
                  f.kind === "project" ? (
                    <div className={s.itemHead}>
                      <span className={s.projectName}>{projectMap[f.slug]?.title ?? f.slug}</span>
                      <span className={s.hint}>Case study</span>
                    </div>
                  ) : (
                    <div className={s.item}>
                      <input className="input" aria-label="Work title" placeholder="Title" value={f.title} maxLength={80} onChange={(e) => updateCustom(f.id, { title: e.target.value })} />
                      <input className="input" aria-label="One line about it" placeholder="One line about it (optional)" value={f.note} maxLength={120} onChange={(e) => updateCustom(f.id, { note: e.target.value })} />
                      <input className="input" aria-label="Work address" placeholder="https:// (optional)" value={f.url} inputMode="url" onChange={(e) => updateCustom(f.id, { url: e.target.value.trim() })} />
                      <ImageField label="Image" value={f.image} onChange={(v) => updateCustom(f.id, { image: v })} uploads={props.uploads} withAlt={false} />
                      <div className={s.itemFoot}>
                        <button type="button" className={s.remove} onClick={() => set("featured", data.featured.filter((x) => x.id !== f.id))}>
                          Remove
                        </button>
                      </div>
                    </div>
                  )
                }
              />
            ) : null}
            <button
              type="button"
              className="btn bs"
              disabled={data.featured.length >= 8}
              onClick={() => set("featured", [...data.featured, { id: newItemId(), kind: "custom", title: "", note: "", url: "", image: null }])}
            >
              Add your own piece
            </button>
          </Section>

          <Section id="sections" title="Sections" intro="Drag to change the order of everything below your bio. Untick a section to hide it.">
            <Sortable
              items={data.sections.map((x) => ({ ...x, id: x.key }))}
              onChange={(next) => set("sections", next.map(({ key, hidden }) => ({ key, hidden })))}
              label={(x) => SECTION_LABELS[x.key]}
              render={(x) => (
                <div className={s.itemFoot}>
                  <span className={s.sectionName}>{SECTION_LABELS[x.key]}</span>
                  <label className={s.check}>
                    <input
                      type="checkbox"
                      checked={!x.hidden}
                      onChange={(e) => set("sections", data.sections.map((y) => (y.key === x.key ? { ...y, hidden: !e.target.checked } : y)))}
                    />
                    Show {SECTION_LABELS[x.key].toLowerCase()}
                  </label>
                </div>
              )}
            />
          </Section>

          <Section id="look" title="Look" intro="Colours follow the visitor's light or dark setting unless you pick one.">
            <fieldset className={s.swatches}>
              <legend>Theme</legend>
              {PRESETS.map((p) => (
                <label key={p} className={s.swatch} style={{ "--sw": PRESET_INFO[p].panel } as React.CSSProperties}>
                  <input type="radio" name="preset" checked={data.theme.preset === p} onChange={() => setTheme({ preset: p })} />
                  <span>{PRESET_INFO[p].label}</span>
                </label>
              ))}
            </fieldset>
            <div className={s.two}>
              <fieldset className={s.chips}>
                <legend>Light or dark</legend>
                {(["auto", "light", "dark"] as const).map((m) => (
                  <label key={m} className={s.chip}>
                    <input type="radio" name="mode" checked={data.theme.mode === m} disabled={data.theme.preset === "night"} onChange={() => setTheme({ mode: m })} />
                    <span>{m === "auto" ? "Follow visitor" : m === "light" ? "Light" : "Dark"}</span>
                  </label>
                ))}
              </fieldset>
              <label className={s.field}>
                <span>Font</span>
                <select className="input" value={data.theme.font} onChange={(e) => setTheme({ font: e.target.value as PortfolioData["theme"]["font"] })}>
                  {Object.entries(FONT_LABELS).map(([k, f]) => (
                    <option key={k} value={k}>
                      {f.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <div className={s.two}>
              <div className={s.color}>
                <label>
                  <input type="color" value={data.theme.panel ?? theme.light.panel} onChange={(e) => setTheme({ panel: e.target.value.toUpperCase() })} />
                  <span>Name card colour</span>
                </label>
                {data.theme.panel ? (
                  <button type="button" className={s.remove} onClick={() => setTheme({ panel: null })}>
                    Use theme colour
                  </button>
                ) : null}
              </div>
              <div className={s.color}>
                <label>
                  <input type="color" value={data.theme.accent ?? theme.light.accent} onChange={(e) => setTheme({ accent: e.target.value.toUpperCase() })} />
                  <span>Button colour</span>
                </label>
                {data.theme.accent ? (
                  <button type="button" className={s.remove} onClick={() => setTheme({ accent: null })}>
                    Use theme colour
                  </button>
                ) : null}
              </div>
            </div>
            <div className={s.two}>
              <div className={s.color}>
                <label>
                  <input type="color" value={data.theme.background ?? theme.light.bg} onChange={(e) => setTheme({ background: e.target.value.toUpperCase() })} />
                  <span>Page background</span>
                </label>
                {data.theme.background ? (
                  <button type="button" className={s.remove} onClick={() => setTheme({ background: null })}>
                    Use theme colour
                  </button>
                ) : null}
              </div>
            </div>
            {warnings.map((w) => (
              <p key={w} className={s.hint} data-tone="error">
                {w}
              </p>
            ))}
            <div className={s.two}>
              <fieldset className={s.chips}>
                <legend>Button shape</legend>
                {(["rounded", "pill", "square"] as const).map((v) => (
                  <label key={v} className={s.chip}>
                    <input type="radio" name="shape" checked={data.theme.shape === v} onChange={() => setTheme({ shape: v })} />
                    <span>{v === "rounded" ? "Rounded" : v === "pill" ? "Pill" : "Square"}</span>
                  </label>
                ))}
              </fieldset>
              <fieldset className={s.chips}>
                <legend>Button style</legend>
                {(["soft", "solid", "outline"] as const).map((v) => (
                  <label key={v} className={s.chip}>
                    <input type="radio" name="fill" checked={data.theme.fill === v} onChange={() => setTheme({ fill: v })} />
                    <span>{v === "soft" ? "Card" : v === "solid" ? "Filled" : "Outline"}</span>
                  </label>
                ))}
              </fieldset>
            </div>
            {props.teamHandle ? (
              <label className={s.check}>
                <input type="checkbox" checked={data.teamLink} onChange={(e) => set("teamLink", e.target.checked)} />
                Link to my studio profile
              </label>
            ) : null}
            {props.profile ? (
              <label className={s.check}>
                <input type="checkbox" checked={data.showProfile} onChange={(e) => set("showProfile", e.target.checked)} />
                Show my skills, experience and projects from my team profile
              </label>
            ) : null}
          </Section>

          <Section id="seo" title="Search and sharing" intro="Leave empty to use your name, title and bio. A share image is made for you.">
            <label className={s.field}>
              <span>
                Page title <Count value={data.seo.title} max={70} />
              </span>
              <input className="input" value={data.seo.title} maxLength={70} placeholder={data.title ? `${data.name}, ${data.title}` : data.name} onChange={(e) => set("seo", { ...data.seo, title: e.target.value })} />
            </label>
            <label className={s.field}>
              <span>
                Description <Count value={data.seo.description} max={160} />
              </span>
              <textarea className="input" rows={2} value={data.seo.description} maxLength={160} placeholder={data.bio.slice(0, 160)} onChange={(e) => set("seo", { ...data.seo, description: e.target.value })} />
            </label>
          </Section>

          {liveUrl ? <Share url={liveUrl} openUrl={openUrl ?? liveUrl} published={published} name={savedName ?? name} /> : null}
          {props.stats ? <Stats stats={props.stats} links={data.links} /> : null}
        </div>

        <aside className={s.side} aria-label="Preview">
          <div className={s.sideHead}>
            <span>Preview</span>
            {theme.scheme === "auto" ? (
              <div className={s.toggle} role="group" aria-label="Preview colours">
                <button type="button" aria-pressed={scheme === "light"} onClick={() => setScheme("light")}>
                  Light
                </button>
                <button type="button" aria-pressed={scheme === "dark"} onClick={() => setScheme("dark")}>
                  Dark
                </button>
              </div>
            ) : null}
          </div>
          <div className={s.phone}>
            <div className={s.screen}>{preview}</div>
          </div>
        </aside>
      </div>

      <button type="button" className={s.fab} onClick={() => setSheet(true)}>
        Preview
      </button>
      {sheet ? (
        <div className={s.sheet} role="dialog" aria-modal="true" aria-label="Preview">
          <div className={s.sheetBar}>
            <span>Preview</span>
            <button type="button" className="btn bs" data-size="sm" onClick={() => setSheet(false)} autoFocus>
              Close
            </button>
          </div>
          <div className={s.sheetBody}>{preview}</div>
        </div>
      ) : null}
    </div>
  );
}

function Share({ url, openUrl, published, name }: { url: string; openUrl: string; published: boolean; name: string }) {
  const [copied, setCopied] = useState(false);
  const qr = useRef<HTMLDivElement>(null);
  function download() {
    const svg = qr.current?.querySelector("svg");
    if (!svg) return;
    const text = new XMLSerializer().serializeToString(svg).replace("<svg", '<svg xmlns="http://www.w3.org/2000/svg" style="background:#fff"');
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([text], { type: "image/svg+xml" }));
    a.download = `${name}-qr.svg`;
    a.click();
    URL.revokeObjectURL(a.href);
  }
  return (
    <Section id="share" title="Share" intro={published ? "Print the code on a card or a slide. It always points to your page." : "Publish your page first; the code works once it's live."}>
      <div className={s.share}>
        <div ref={qr}>
          <QrCode value={url} label={`QR code for ${url}`} size={168} />
        </div>
        <div className={s.shareCtl}>
          <code className={s.url}>{url.replace("https://", "")}</code>
          <div className={s.inline}>
            <button
              type="button"
              className="btn bs"
              data-size="sm"
              onClick={() => {
                void navigator.clipboard?.writeText(url).then(() => setCopied(true));
                setTimeout(() => setCopied(false), 2000);
              }}
            >
              {copied ? "Copied" : "Copy link"}
            </button>
            <button type="button" className="btn bs" data-size="sm" onClick={download}>
              Download QR
            </button>
            {published ? (
              <a className="btn bs" data-size="sm" href={openUrl} target="_blank" rel="noopener noreferrer">
                Open page
              </a>
            ) : null}
          </div>
        </div>
      </div>
    </Section>
  );
}

function Stats({ stats, links }: { stats: StatsSummary; links: PortfolioLink[] }) {
  const max = Math.max(1, ...stats.daily.map((d) => d.views));
  const top = links
    .map((l) => ({ label: l.label || "Untitled", n: stats.byLink[l.id] ?? 0 }))
    .filter((l) => l.n > 0)
    .sort((a, b) => b.n - a.n)
    .slice(0, 6);
  return (
    <Section id="stats" title="Last 30 days" intro="Counted without cookies. Visitors aren't identified or tracked.">
      <dl className={s.kpis}>
        <div>
          <dt>Views</dt>
          <dd>{stats.views.toLocaleString("en")}</dd>
        </div>
        <div>
          <dt>Link clicks</dt>
          <dd>{stats.clicks.toLocaleString("en")}</dd>
        </div>
      </dl>
      <div className={s.bars} role="img" aria-label={`Daily views over the last 30 days, highest ${max}.`}>
        {stats.daily.map((d) => (
          <span key={d.day} style={{ height: `${Math.max(4, (d.views / max) * 100)}%` }} data-zero={d.views === 0 ? "" : undefined} title={`${d.day}: ${d.views} views`} />
        ))}
      </div>
      {top.length ? (
        <ol className={s.topList}>
          {top.map((t) => (
            <li key={t.label}>
              <span>{t.label}</span>
              <span>{t.n}</span>
            </li>
          ))}
        </ol>
      ) : null}
    </Section>
  );
}
