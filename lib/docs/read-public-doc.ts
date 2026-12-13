import "server-only"

import fs from "node:fs"
import path from "node:path"

import type { PublicDoc } from "@/lib/docs/public-docs"

export function readPublicDoc(doc: PublicDoc): string {
  try {
    const raw = fs.readFileSync(path.join(process.cwd(), "docs", doc.file), "utf8")
    return raw.replace(/^# [^\n]*\n+/, "")
  } catch {
    return [
      `# ${doc.title} unavailable`,
      "",
      "The guide content could not be loaded. Open the documentation index instead.",
    ].join("\n")
  }
}
