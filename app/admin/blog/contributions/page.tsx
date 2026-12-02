import { AdminNav } from "@/components/admin-nav"
import { ContributionQueue } from "@/components/admin/blog/contribution-queue"
import { reviewQueue } from "@/lib/connected-business/blog-studio"

export const dynamic = "force-dynamic"

/**
 * Posts founders wrote in the Blog Studio and submitted for review.
 *
 * Approving publishes through the same path an admin-written article uses, so
 * the announcement and the search ping are never skipped for a customer post.
 */
export default async function AdminBlogContributionsPage() {
  const queue = await reviewQueue()

  return (
    <div className="min-h-svh bg-background">
      <AdminNav />
      <main className="mx-auto w-full max-w-4xl space-y-6 px-4 py-8 sm:px-6">
        <header>
          <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground">Content Studio</p>
          <h1 className="mt-1 text-2xl font-semibold">Founder contributions</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">
            {queue.length === 0
              ? "No founder post is waiting for an editor."
              : `${queue.length} ${queue.length === 1 ? "post is" : "posts are"} waiting, oldest first. Approving publishes to the Atai blog and sends the announcement; sending back returns the post to its author with your note.`}
          </p>
        </header>

        <ContributionQueue initial={queue} />
      </main>
    </div>
  )
}
