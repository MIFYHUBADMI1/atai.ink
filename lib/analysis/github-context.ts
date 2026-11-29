/**
 * The builder needs both the shape of the imported repository and the key
 * files. Keeping this pure lets the server build routes and the client review
 * panel produce the same "existing codebase" block without importing the
 * GitHub API client into the browser bundle.
 */
export function githubBuildContext(project: {
  githubSnapshot?: string
  githubFileTree?: string
  githubLanguage?: string
}): string | undefined {
  const snapshot = project.githubSnapshot?.trim()
  if (!snapshot) return undefined
  const tree = project.githubFileTree?.trim()
  const language = project.githubLanguage?.trim()
  const languageNote =
    language && !/^(javascript|typescript)$/i.test(language)
      ? `The repository is primarily ${language}. Atai builds on Next.js/React, so treat this code as behavioural reference and reproduce the needed features in the supported stack.`
      : ""
  return [languageNote, tree ? `Repository structure:\n${tree}` : "", `Key files:\n${snapshot}`]
    .filter(Boolean)
    .join("\n\n")
}
