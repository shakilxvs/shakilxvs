import type { Metadata } from "next";
import { headers } from "next/headers";
import { requireRole } from "@/lib/auth/guard";
import { getDb } from "@/lib/db";
import { PRODUCTION_ORIGIN, siteUrl } from "@/lib/site-url";
import { mediaConfig } from "@/modules/media/config";
import { portfolioDataSchema } from "@/modules/portfolio/data";
import {
  featurableProjects,
  getMyPortfolio,
  getPersonForMember,
  listedOnTeam,
  portfolioProfile,
  staffDefaultData,
  staffPersonWithoutPage,
  starterPortfolio,
  statsSummary,
  suggestUsername,
} from "@/modules/portfolio/queries";
import { portfolioUrl, subdomainsLive } from "@/modules/portfolio/urls";
import { THEME_FONT_FACES } from "@/modules/site/theme-fonts";
import { PortfolioEditor } from "./editor";

export const metadata: Metadata = { title: "My portfolio" };

export default async function Page() {
  const session = await requireRole("team", "/hub/portfolio");
  const db = getDb();
  const isAdmin = session.roles.includes("admin");
  const [mine, person, projects] = await Promise.all([getMyPortfolio(db, session.user.id), getPersonForMember(db, session.user.id, isAdmin), featurableProjects()]);
  const parsed = mine ? portfolioDataSchema.safeParse(mine.data) : null;
  // The owner with no saved page: it is already live at their handle, built from the team profile.
  const defaultLive = !mine && person && (isAdmin || person.isFounder) ? Boolean(await staffPersonWithoutPage(db, person.handle)) : false;
  const initial = parsed?.success
    ? parsed.data
    : person && (isAdmin || person.isFounder)
      ? await staffDefaultData(person)
      : starterPortfolio(session.user.name, person);
  const username =
    mine?.username ?? (defaultLive && person ? person.handle : await suggestUsername(db, person?.handle || session.user.name || session.user.email.split("@")[0]));
  const stats = mine ? await statsSummary(db, mine.id) : null;
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  // The approved team profile shows on the page while the member is listed on the Team page.
  const profile = person && listedOnTeam(person) ? portfolioProfile(person, projects) : null;

  return (
    <>
      {/* Every portfolio font, so the preview can switch between them (self-hosted files). */}
      <style nonce={nonce} dangerouslySetInnerHTML={{ __html: Object.values(THEME_FONT_FACES).join("") }} />
      <PortfolioEditor
        initial={initial}
        username={username}
        saved={Boolean(mine)}
        defaultLive={defaultLive}
        published={mine ? mine.published : defaultLive}
        disabled={mine?.disabledAt ? mine.disabledReason || "-" : null}
        uploads={mediaConfig().uploads}
        projects={projects}
        stats={stats}
        publicBase={portfolioUrl("{u}")}
        openBase={portfolioUrl("{u}")}
        siteOrigin={subdomainsLive() ? PRODUCTION_ORIGIN : siteUrl()}
        teamHandle={person?.handle ?? null}
        profile={profile}
      />
    </>
  );
}
