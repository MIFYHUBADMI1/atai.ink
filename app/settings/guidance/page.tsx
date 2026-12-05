import Link from "next/link"
import { redirect } from "next/navigation"
import { ArrowRight, Compass, ShieldCheck } from "lucide-react"
import { SettingsShell } from "@/components/settings/settings-shell"
import { GuidancePreferences } from "@/components/settings/guidance-preferences"
import { getCurrentUser } from "@/lib/auth/session"
import { readTourPreferences } from "@/lib/tour/preferences"

/**
 * Founder-owned guidance settings. The prompt switch hides passive tour
 * offers; it never removes the Tour Center or a tour the founder starts.
 */
export default async function GuidanceSettingsPage() {
  const user = await getCurrentUser()
  if (!user) redirect("/login?next=%2Fsettings%2Fguidance")

  const preferences = readTourPreferences(user)

  return (
    <SettingsShell title="Guidance & tours">
      <div className="flex flex-col gap-8">
        <header>
          <p className="font-mono text-xs uppercase tracking-widest text-muted-foreground">Guidance</p>
          <h1 className="mt-3 text-4xl font-semibold tracking-tight">Guidance &amp; tours</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">
            Control the help Atai offers while you work. These settings change what you see, not what your businesses
            can do.
          </p>
        </header>

        <GuidancePreferences showPrompts={preferences.showPrompts} />

        <section className="rounded-xl border border-border bg-card/50 p-5">
          <div className="flex items-start gap-3">
            <Compass className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
            <div className="min-w-0">
              <h2 className="text-sm font-medium">How a tour behaves</h2>
              <p className="mt-1.5 text-sm leading-6 text-muted-foreground">
                A tour highlights real controls, explains what each one does and why it exists, and waits for you to
                act. It never presses a button that costs credits, publishes, or deletes anything. Leaving a tour
                keeps your place, so you can resume it later.
              </p>
              <Link
                href="/tours"
                className="mt-3 inline-flex items-center gap-1 text-sm text-primary hover:underline"
              >
                Browse the guided tours
                <ArrowRight className="size-3.5" aria-hidden />
              </Link>
            </div>
          </div>
        </section>

        <section className="rounded-xl border border-border bg-card/50 p-5">
          <div className="flex items-start gap-3">
            <ShieldCheck className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
            <div className="min-w-0">
              <h2 className="text-sm font-medium">What this setting never does</h2>
              <p className="mt-1.5 text-sm leading-6 text-muted-foreground">
                It does not remove a tour from your account, reset your progress, or stop a tour you start yourself.
                It only hides the passive “On this page” prompt.
              </p>
            </div>
          </div>
        </section>
      </div>
    </SettingsShell>
  )
}
