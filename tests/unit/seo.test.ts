import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { articleLd, breadcrumbLd, jobPostingLd, organizationLd, personLd, serializeLd, serviceLd } from "@/lib/seo/jsonld";
import { pageMetadata } from "@/lib/seo/metadata";

const ORIGIN = "https://example.test";

describe("JSON-LD builders", () => {
  beforeEach(() => {
    process.env.NEXT_PUBLIC_SITE_URL = ORIGIN;
  });
  afterEach(() => {
    delete process.env.NEXT_PUBLIC_SITE_URL;
  });

  it("describes the organisation with its founder and lowercase brand", () => {
    const org = organizationLd();
    expect(org.name).toBe("shakilxvs");
    expect(org["@id"]).toBe(`${ORIGIN}/#organization`);
    expect(org.founder).toEqual({ "@id": `${ORIGIN}/#founder` });
  });

  it("is also a ProfessionalService serving worldwide, with the published services as its catalogue", () => {
    const org = organizationLd(undefined, [
      { slug: "brand-identity", name: "Brand & Identity", description: "Brands that hold up." },
      { slug: "commerce-engineering", name: "Commerce", description: "" },
    ]);
    expect(org["@type"]).toEqual(["Organization", "ProfessionalService"]);
    expect(org.areaServed).toEqual({ "@type": "Place", name: "Worldwide" });
    expect(org.logo).toBe(`${ORIGIN}/icons/icon-512.png`);
    const catalogue = org.hasOfferCatalog as { "@type": string; itemListElement: { itemOffered: Record<string, unknown> }[] };
    expect(catalogue["@type"]).toBe("OfferCatalog");
    expect(catalogue.itemListElement.map((o) => o.itemOffered)).toEqual([
      { "@type": "Service", name: "Brand & Identity", url: `${ORIGIN}/services/brand-identity`, description: "Brands that hold up.", provider: { "@id": `${ORIGIN}/#organization` } },
      { "@type": "Service", name: "Commerce", url: `${ORIGIN}/services/commerce-engineering`, provider: { "@id": `${ORIGIN}/#organization` } },
    ]);
    // Valid JSON-LD: no undefined values, absolute URLs, and nothing invented.
    const json = JSON.stringify(org);
    expect(JSON.parse(json)).toEqual(org);
    for (const key of ["aggregateRating", "review", "telephone", "priceRange", "offers"]) expect(json).not.toContain(`"${key}"`);
    for (const url of json.match(/"(url|logo|image)":"[^"]*"/g) ?? []) expect(url).toContain(ORIGIN);
    expect(organizationLd().hasOfferCatalog).toBeUndefined();
  });

  it("gives the founder profile the shared founder id", () => {
    expect(personLd({ name: "Shakil Ahmed", path: "/team/shakil", jobTitle: "Founder" })["@id"]).toBe(`${ORIGIN}/#founder`);
    expect(personLd({ name: "A", path: "/team/a", jobTitle: "Dev" })["@id"]).toBe(`${ORIGIN}/team/a#person`);
  });

  it("builds service, article, job and breadcrumb nodes with absolute URLs", () => {
    expect(serviceLd({ name: "X", path: "/services/x", description: "d" }).url).toBe(`${ORIGIN}/services/x`);
    const art = articleLd({ title: "T", path: "/insights/t", description: "d", published: "2026-01-01" });
    expect(art.dateModified).toBe("2026-01-01");
    const job = jobPostingLd({ title: "Dev", path: "/careers/dev", description: "d", datePosted: "2026-01-01", employmentType: "FULL_TIME", remote: true });
    expect(job.jobLocationType).toBe("TELECOMMUTE");
    const bc = breadcrumbLd([{ name: "Home", path: "/" }, { name: "Work", path: "/work" }]);
    expect((bc.itemListElement as { position: number; item: string }[])[1]).toMatchObject({ position: 2, item: `${ORIGIN}/work` });
  });

  it("serialises without a script breakout", () => {
    expect(serializeLd({ a: "</script><script>alert(1)</script>" })).not.toContain("</script>");
  });
});

describe("pageMetadata", () => {
  it("sets the canonical path and social cards", () => {
    const m = pageMetadata({ title: "Work", description: "d", path: "/work" });
    expect(m.alternates?.canonical).toBe("/work");
    expect(m.openGraph).toMatchObject({ title: "Work", url: "/work", siteName: "shakilxvs" });
    expect(m.robots).toBeUndefined();
  });

  it("gives every page the default social image unless it brings its own", () => {
    const images = (m: ReturnType<typeof pageMetadata>) => (m.openGraph as { images?: { url: string }[] }).images;
    expect(images(pageMetadata({ title: "T", description: "d", path: "/t" }))?.[0]).toMatchObject({ url: "/og.png", width: 1200, height: 630 });
    expect(images(pageMetadata({ title: "T", description: "d", path: "/t", image: "/x.png" }))?.[0]).toMatchObject({ url: "/x.png" });
  });

  it("leaves images out for routes with their own opengraph-image file, unless the CMS sets one", () => {
    const og = (m: ReturnType<typeof pageMetadata>) => m.openGraph as { images?: { url: string }[] };
    expect(og(pageMetadata({ title: "T", description: "d", path: "/work/x", fileImage: true }))).not.toHaveProperty("images");
    expect(og(pageMetadata({ title: "T", description: "d", path: "/work/x", fileImage: true, image: "/cms.png" })).images?.[0]).toMatchObject({ url: "/cms.png" });
  });

  it("can keep a page out of search", () => {
    expect(pageMetadata({ title: "S", description: "d", path: "/s", noindex: true }).robots).toMatchObject({ index: false });
  });
});
