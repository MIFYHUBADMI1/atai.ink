import Link from "next/link"

import { getCurrentUser } from "@/lib/auth/session"

import { EmptyPanel } from "@/components/connected-business/page-ui"
import { buttonVariants } from "@/components/ui/button"
import { ShieldQuestion } from "lucide-react"

/**
 * A business page can only answer "not found" when this account is not a member
 * or the business no longer exists. Say that plainly instead of the generic
 * marketing-site 404: after an OAuth round-trip the most common cause is simply
 * being signed in with a different account.
 */
export default async function BusinessNotFound() {
  const user = await getCurrentUser().catch(() => null)
  const account = user?.email ? ` You are signed in as ${user.email}.` : ""

  return (
    <div className="mx-auto flex min-h-[60svh] w-full max-w-2xl items-center px-4 py-10">
      <EmptyPanel
        icon={ShieldQuestion}
        title="This business is not available on this account"
        description={`If you just connected GitHub, you may be signed in with a different Atai account.${account} Sign in with the account that owns the business, or open All businesses to see what this account can reach. Nothing was changed.`}
        action={
          <>
            <Link href="/projects" className={buttonVariants()}>
              All businesses
            </Link>
            <Link href="/login" className={buttonVariants({ variant: "outline" })}>
              Sign in with another account
            </Link>
          </>
        }
      />
    </div>
  )
}
