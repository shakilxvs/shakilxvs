import { Mark } from "@/components/brand/logo";
import { AssistantLauncher } from "@/components/site/assistant/launcher";
import { Reveal } from "@/components/site/reveal";
import { AnnouncementBar, ErrorCopy, SiteTheme, SkipLink } from "@/components/site/site-chrome";
import { SiteFooter } from "@/components/site/site-footer";
import { SiteHeader } from "@/components/site/site-header";
import { publicCopy } from "@/modules/assistant/copy";
import { getAssistantConfig } from "@/modules/assistant/server";
import { isAdminPreview } from "@/modules/site/queries";

export default async function SiteLayout({ children }: LayoutProps<"/">) {
  const assistant = await getAssistantConfig();
  // Not inside the site editor's preview, where it would sit over the page being edited.
  const showAssistant = assistant.enabled && !(await isAdminPreview());
  return (
    <>
      <SiteTheme />
      <SkipLink />
      <AnnouncementBar />
      <SiteHeader />
      <main id="main">{children}</main>
      <SiteFooter />
      {showAssistant ? (
        <AssistantLauncher mark={<Mark size={30} />} keepDays={assistant.logConversations ? assistant.retentionDays : 0} copy={publicCopy(assistant.copy)} />
      ) : null}
      <ErrorCopy />
      <Reveal />
    </>
  );
}
