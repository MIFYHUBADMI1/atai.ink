import { DashboardShell } from "@/components/dashboard/dashboard-shell"
import { ExistingBusinessWizard } from "@/components/existing-business/intake-wizard"
import { CreateWorkspaceShell } from "@/components/new-project/create-shell"
import { requireOnboardedPage } from "@/lib/auth/page-guard"
import { BUSINESS_OBJECTIVES } from "@/lib/existing-business/objectives"

export const metadata = {
  title: "Connect your existing business · Atai",
}

export default async function NewExistingBusinessPage() {
  await requireOnboardedPage("/new/existing")

  return (
    <DashboardShell title="Connect your existing business">
      <CreateWorkspaceShell
        kicker="Already running something real"
        title="Connect the business you already run."
        description="Built with Cursor, Lovable, Bolt, Replit or v0? This is the path. Your application stays where it is — nothing is rebuilt or redeployed. Atai reads your public pages and your own words, then writes an honest first read of the business. Free in 2027: the read, the behavioral analytics, the SEO audits, the AI fix prompts and the Marketing Studio are included for every atai.ink account."
        backLabel="All starting points"
        heroTourTarget="existing-business-intro"
      >
        <ExistingBusinessWizard
          objectives={BUSINESS_OBJECTIVES.map((objective) => ({
            id: objective.id,
            label: objective.label,
            blurb: objective.blurb,
          }))}
        />
      </CreateWorkspaceShell>
    </DashboardShell>
  )
}
