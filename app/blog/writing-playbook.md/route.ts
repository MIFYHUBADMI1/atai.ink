import fs from "node:fs"
import path from "node:path"

/**
 * The writing playbook is a real Markdown file in `docs/`, served as a
 * download so the studio and the repository never drift apart. It is public:
 * the playbook is guidance, not customer data.
 */
export const dynamic = "force-static"

const FILENAME = "atai-blog-writing-playbook.md"

export async function GET() {
  try {
    const markdown = fs.readFileSync(path.join(process.cwd(), "docs", "BLOG_WRITING_PLAYBOOK.md"), "utf8")
    return new Response(markdown, {
      headers: {
        "Content-Type": "text/markdown; charset=utf-8",
        "Content-Disposition": `attachment; filename="${FILENAME}"`,
        "Cache-Control": "public, max-age=0, s-maxage=3600, stale-while-revalidate=86400",
      },
    })
  } catch {
    return new Response("The writing playbook is unavailable.", {
      status: 404,
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    })
  }
}
