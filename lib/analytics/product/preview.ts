/**
 * Query flag the browser snippet reads so a page loaded inside an Atai
 * workspace preview never enters the founder's own numbers. Kept in one place
 * because the snippet (plain JS in `public/`) and the preview (TypeScript)
 * have to agree on the exact spelling.
 */
export const PREVIEW_PARAM = "atai_preview"
