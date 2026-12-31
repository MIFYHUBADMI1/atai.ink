"use client"

import { useEffect } from "react"

/** The snippet's anonymous visitor id, in localStorage and mirrored to a cookie. */
const VISITOR_KEY = "atai_vid"
/** The snippet's own opt-out flag; consent is the visitor's to withdraw. */
const OPT_OUT_KEY = "atai_optout"
const COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24 * 365

/**
 * Mirrors the snippet's anonymous visitor id into a first-party cookie so a
 * server-side conversion carries the same `visitorId` as the page views that
 * led to it. The shared snippet stays cookie-free by design; this cookie is
 * atai.ink's own, is disclosed in the privacy notice, and holds nothing but an
 * opaque id. A no-op when the snippet is not installed.
 */
export function AtaiVisitorLink() {
  useEffect(() => {
    function link() {
      try {
        const optedOut =
          window.localStorage.getItem(OPT_OUT_KEY) === "1" ||
          navigator.doNotTrack === "1" ||
          navigator.doNotTrack === "yes"
        if (optedOut) {
          document.cookie = `${VISITOR_KEY}=; path=/; max-age=0; SameSite=Lax`
          return
        }
        if (document.cookie.includes(`${VISITOR_KEY}=`)) return
        const id = window.localStorage.getItem(VISITOR_KEY)
        if (!id) return
        document.cookie = `${VISITOR_KEY}=${encodeURIComponent(id)}; path=/; max-age=${COOKIE_MAX_AGE_SECONDS}; SameSite=Lax`
      } catch {
        /* storage blocked — no cookie, and nothing to report */
      }
    }

    link()
    // The snippet is deferred, so the id can appear after this mount. A press
    // always precedes a submit, and a capture listener runs before the form's
    // own handler, so the cookie is in place when the request is sent.
    document.addEventListener("pointerdown", link, true)
    document.addEventListener("keydown", link, true)
    document.addEventListener("click", link, true)
    window.addEventListener("pageshow", link)
    return () => {
      document.removeEventListener("pointerdown", link, true)
      document.removeEventListener("keydown", link, true)
      document.removeEventListener("click", link, true)
      window.removeEventListener("pageshow", link)
    }
  }, [])

  return null
}
