/** Email templates: the emails the CRM sends by itself, saved emails and SMS / WhatsApp texts, and the look of every email. */
import { useSearchParams } from "react-router-dom";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAuth } from "@/context/auth";
import { AutomaticEmails } from "./automatic-emails";
import { EmailDesignForm } from "./email-design";
import { SavedTemplates } from "./saved-templates";
import { SavedTexts } from "./saved-texts";

type Tab = "automatic" | "saved" | "texts" | "design";

export default function EmailTemplatesPage() {
  const { user } = useAuth();
  const admin = !!user?.is_staff;
  const [params, setParams] = useSearchParams();
  const asked = params.get("tab") as Tab | null;
  const first: Tab = admin ? "automatic" : "saved";
  const allowed: Tab[] = admin ? ["automatic", "saved", "texts", "design"] : ["saved", "texts"];
  const tab: Tab = asked && allowed.includes(asked) ? asked : first;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl leading-8 font-semibold tracking-[-0.48px]">Email templates</h1>
      </div>

      <Tabs
        value={tab}
        onValueChange={(v) => setParams(v === first ? {} : { tab: v }, { replace: true })}
        className="space-y-4"
      >
        <TabsList>
          {admin && <TabsTrigger value="automatic">Automatic</TabsTrigger>}
          <TabsTrigger value="saved">Saved emails</TabsTrigger>
          <TabsTrigger value="texts">Saved texts</TabsTrigger>
          {admin && <TabsTrigger value="design">Design</TabsTrigger>}
        </TabsList>
        {admin && (
          <TabsContent value="automatic">
            <AutomaticEmails />
          </TabsContent>
        )}
        <TabsContent value="saved">
          <SavedTemplates />
        </TabsContent>
        <TabsContent value="texts">
          <SavedTexts />
        </TabsContent>
        {admin && (
          <TabsContent value="design">
            <EmailDesignForm />
          </TabsContent>
        )}
      </Tabs>
    </div>
  );
}
