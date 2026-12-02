import {
  buildFullSeoClipboardSummary,
  buildFullSeoFixBriefMarkdown,
  seoFixBriefFilename,
  type SeoBriefInput,
  type SeoBriefSuggestionFile,
} from "@/lib/connected-business/seo-fix-brief"

export type SeoExportKind = "brief" | "copy"
export type SeoExportState = "idle" | "busy" | "done"

/** Loads stage 05 files for the export. Injected so tests never touch the network. */
export type SeoBriefSuggestionLoader = (businessId: string) => Promise<SeoBriefSuggestionFile[]>

export interface SeoExportPayload {
  filename: string
  /** The .md file: every stage plus the implementation playbook. */
  markdown: string
  /** The paste-ready report: the same five stages, without the playbook. */
  clipboard: string
}

export function seoExportLabel(kind: SeoExportKind, state: SeoExportState): string {
  if (kind === "brief") {
    if (state === "busy") return "Preparing brief…"
    if (state === "done") return "Brief downloaded"
    return "Download fix brief"
  }
  if (state === "busy") return "Copying…"
  if (state === "done") return "Copied all 5 stages"
  return "Copy SEO findings"
}

/**
 * Builds both exports from one input. Suggestions are fetched once per export
 * when a loader is supplied; a failed load is reported inside the files rather
 * than failing the whole export, because stages 01–04 are still worth having.
 */
export async function buildSeoExportPayload(
  input: SeoBriefInput,
  loadSuggestions?: SeoBriefSuggestionLoader,
  generatedAt = Date.now(),
): Promise<SeoExportPayload> {
  let suggestions = input.suggestions ?? null
  let suggestionsNote = input.suggestionsNote ?? null

  if (loadSuggestions && input.journey.businessId) {
    try {
      suggestions = await loadSuggestions(input.journey.businessId)
    } catch {
      suggestions = null
      suggestionsNote = "The SEO Specialist suggestion files could not be loaded for this export."
    }
  }

  const withStages: SeoBriefInput = {
    ...input,
    generatedAt,
    ...(suggestions ? { suggestions } : {}),
    ...(suggestionsNote ? { suggestionsNote } : {}),
  }

  return {
    filename: seoFixBriefFilename(input.journey.hostname ?? input.siteUrl, generatedAt),
    markdown: buildFullSeoFixBriefMarkdown(withStages),
    clipboard: buildFullSeoClipboardSummary(withStages),
  }
}

/** Clipboard write with the documented fallback for non-secure contexts. */
export async function copyToClipboard(text: string): Promise<boolean> {
  const nav = typeof navigator === "undefined" ? null : navigator
  if (nav?.clipboard?.writeText) {
    try {
      await nav.clipboard.writeText(text)
      return true
    } catch {
      // Fall through to the textarea path; some browsers refuse without focus.
    }
  }
  if (typeof document === "undefined") return false
  try {
    const area = document.createElement("textarea")
    area.value = text
    area.setAttribute("readonly", "")
    area.style.position = "fixed"
    area.style.top = "0"
    area.style.left = "0"
    area.style.opacity = "0"
    document.body.appendChild(area)
    area.select()
    const copied = document.execCommand("copy")
    area.remove()
    return copied
  } catch {
    return false
  }
}

export function downloadTextFile(filename: string, content: string, mime = "text/markdown;charset=utf-8"): boolean {
  if (typeof document === "undefined" || typeof URL === "undefined" || !URL.createObjectURL) return false
  try {
    const blob = new Blob([content], { type: mime })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement("a")
    anchor.href = url
    anchor.download = filename
    anchor.rel = "noopener"
    document.body.appendChild(anchor)
    anchor.click()
    anchor.remove()
    URL.revokeObjectURL(url)
    return true
  } catch {
    return false
  }
}
