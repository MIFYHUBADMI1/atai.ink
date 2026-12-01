"use client"

import { Download } from "lucide-react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import {
  buildSeoFixBrief,
  seoFixBriefFilename,
  type SeoBriefInput,
} from "@/lib/connected-business/seo-fix-brief"

/**
 * The brief is generated in the browser from the same evidence the journey
 * already shows. It never calls the model and never charges a credit.
 */
export function SeoBriefDownloadButton({ input }: { input: SeoBriefInput }) {
  function download() {
    try {
      const generatedAt = input.generatedAt ?? Date.now()
      const brief = buildSeoFixBrief({ ...input, generatedAt })
      const filename = seoFixBriefFilename(input.journey.hostname ?? input.siteUrl, generatedAt)
      const blob = new Blob([brief], { type: "text/markdown;charset=utf-8" })
      const url = URL.createObjectURL(blob)
      const anchor = document.createElement("a")
      anchor.href = url
      anchor.download = filename
      anchor.rel = "noopener"
      document.body.appendChild(anchor)
      anchor.click()
      anchor.remove()
      URL.revokeObjectURL(url)
      toast.success("Fix brief downloaded — hand it to your coding agent.")
    } catch {
      toast.error("The fix brief could not be created. Try again from the Understand step.")
    }
  }

  return (
    <Button type="button" size="sm" variant="outline" onClick={download}>
      <Download className="mr-2 size-3.5" aria-hidden />
      Download fix brief
    </Button>
  )
}
