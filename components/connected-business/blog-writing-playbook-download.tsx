import Link from "next/link"
import { Download } from "lucide-react"

import { buttonVariants } from "@/components/ui/button"
import { cn } from "@/lib/utils"

/**
 * A plain link to the real Markdown file in `docs/`, served by the
 * `/blog/writing-playbook.md` route. It works in server and client components,
 * needs no JavaScript, and never spends a credit.
 */
export function BlogWritingPlaybookDownload({
  label = "Download the writing playbook",
  className,
}: {
  label?: string
  className?: string
}) {
  return (
    <Link
      href="/blog/writing-playbook.md"
      download="atai-blog-writing-playbook.md"
      className={cn(buttonVariants({ variant: "outline", size: "sm" }), "gap-2", className)}
    >
      <Download className="size-3.5" aria-hidden />
      {label}
    </Link>
  )
}
