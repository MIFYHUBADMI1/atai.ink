/**
 * Founder-owned guidance preferences.
 *
 * The only switch today is whether Atai offers the in-context "On this page"
 * tour bar. Turning it off hides the prompts; it does not remove the tour
 * library, because a founder who opens `/tours` has explicitly asked for one.
 */

export interface TourPreferences {
  /** Show the in-context "On this page" tour bar. Defaults to true. */
  showPrompts: boolean
}

type PreferenceSource = {
  tourPreferences?: {
    showPrompts?: boolean
  }
} | null | undefined

/** A missing or malformed preference is the default, not an accident. */
export function readTourPreferences(user: PreferenceSource): TourPreferences {
  return { showPrompts: user?.tourPreferences?.showPrompts !== false }
}

/** The single rule the launcher uses; absent data means "show". */
export function shouldShowTourPrompts(preferences: TourPreferences | null | undefined): boolean {
  return preferences?.showPrompts !== false
}
