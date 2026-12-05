import Link from "next/link"
import { LockKeyhole } from "lucide-react"

import { buttonVariants } from "@/components/ui/button"
import { cn } from "@/lib/utils"

/**
 * A server-rendered plan gate for a page whose feature the current plan does
 * not include. The API refuses the work as well; this is the honest UI.
 */
export function PlanFeatureGate({
  title,
  description,
  requiredPlan = "Premium Starter",
  className,
}: {
  title: string
  description: string
  requiredPlan?: string
  className?: string
}) {
  return (
    <section className={cn("mx-auto w-full max-w-2xl px-6 py-16", className)}>
      <div className="rounded-2xl border border-border bg-card p-8 text-center">
        <div className="mx-auto flex size-11 items-center justify-center rounded-xl bg-primary/10">
          <LockKeyhole className="size-5 text-primary" aria-hidden />
        </div>
        <h2 className="mt-4 text-xl font-semibold tracking-tight">{title}</h2>
        <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-muted-foreground text-pretty">
          {description}
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
          <Link href="/pricing" className={buttonVariants({ size: "sm" })}>
            See {requiredPlan} and other plans
          </Link>
          <Link href="/settings/billing" className={buttonVariants({ variant: "outline", size: "sm" })}>
            Billing
          </Link>
        </div>
      </div>
    </section>
  )
}
