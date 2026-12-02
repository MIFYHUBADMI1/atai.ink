"use client"

import { MarkdownRenderer } from "@/components/markdown-renderer"
import { cn } from "@/lib/utils"

export function CofounderMarkdown({
  children,
  variant = "assistant",
}: {
  children: string
  variant?: "assistant" | "user"
}) {
  return (
    <div
      className={cn(
        "cofounder-md",
        variant === "user" &&
          "text-right [&_p]:text-right [&_ul]:text-left [&_ol]:text-left [&_pre]:text-left [&_blockquote]:text-left",
      )}
    >
      <MarkdownRenderer variant="chat">{children}</MarkdownRenderer>
    </div>
  )
}
