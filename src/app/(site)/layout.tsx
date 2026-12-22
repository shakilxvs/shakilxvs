import { Mark } from "@/components/brand/logo";
import { AssistantLauncher } from "@/components/site/assistant/launcher";
import { Reveal } from "@/components/site/reveal";
import { AnnouncementBar, ErrorCopy, SiteTheme, SkipLink } from "@/components/site/site-chrome";
import { SiteFooter } from "@/components/site/site-footer";
import { SiteHeader } from "@/components/site/site-header";
import { publicCopy } from "@/modules/assistant/copy";
import { getAssistantConfig } from "@/modules/assistant/server";

export default async function SiteLayout({ children }: LayoutProps<"/">) {
  const assistant = await getAssistantConfig();
  return (
    <>
      <SiteTheme />
      <SkipLink />
      <AnnouncementBar />
      <SiteHeader />
      <main id="main">{children}</main>
      <SiteFooter />
      {assistant.enabled ? (
        <AssistantLauncher mark={<Mark size={30} />} keepDays={assistant.logConversations ? assistant.retentionDays : 0} copy={publicCopy(assistant.copy)} />
      ) : null}
      <ErrorCopy />
      <Reveal />
    </>
  );
}
