import { Mark } from "@/components/brand/logo";
import { AssistantLauncher } from "@/components/site/assistant/launcher";
import { SiteFooter } from "@/components/site/site-footer";
import { SiteHeader } from "@/components/site/site-header";
import { publicCopy } from "@/modules/assistant/copy";
import { getAssistantConfig } from "@/modules/assistant/server";

export default async function SiteLayout({ children }: LayoutProps<"/">) {
  const assistant = await getAssistantConfig();
  return (
    <>
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-full focus:bg-surface focus:px-4 focus:py-2"
      >
        Skip to content
      </a>
      <SiteHeader />
      <main id="main">{children}</main>
      <SiteFooter />
      {assistant.enabled ? (
        <AssistantLauncher mark={<Mark size={30} />} keepDays={assistant.logConversations ? assistant.retentionDays : 0} copy={publicCopy(assistant.copy)} />
      ) : null}
    </>
  );
}
