/**
 * Atai SDK — public client.
 *
 * One class, one constructor, no global state:
 *
 * ```ts
 * const atai = Atai.fromEnv()
 * const result = await atai.ai.chat({ messages: [{ role: "user", content: "Hello" }] })
 * ```
 *
 * The client is an instance model: create one per runtime environment or
 * project credential. Concurrent calls are safe and fully isolated (no
 * shared mutable request state, no credential cross-talk).
 *
 * @module client
 */

import { resolveConfig } from "./config.js"
import { AtaiError } from "./errors.js"
import { SDK_VERSION } from "./version.js"
import { AiCapability } from "./capabilities/ai.js"
import { VoiceCapability } from "./capabilities/voice.js"
import { SearchCapability } from "./capabilities/search.js"
import { WebCapability } from "./capabilities/web.js"
import { EmailCapability } from "./capabilities/email.js"
import { NotificationsCapability } from "./capabilities/notifications.js"
import { MapsCapability } from "./capabilities/maps.js"
import { CalendarCapability } from "./capabilities/calendar.js"
import { VectorsCapability } from "./capabilities/vectors.js"
import { DatabaseCapability } from "./capabilities/database.js"
import { PaymentsCapability } from "./capabilities/payments.js"
import { AnalyticsCapability } from "./capabilities/analytics.js"
import { HealthCapability } from "./capabilities/health.js"
import type { AtaiConfig } from "./types.js"

export class Atai {
  /** The SDK version, also sent as `x-atai-sdk-version`. */
  public static readonly version = SDK_VERSION

  /**
   * Create a client from `ATAI_API_KEY` without validating at import time.
   *
   * The returned client is lazy: constructing it never throws when the key is
   * missing, so a Next.js build, a preview, a test or a keyless environment can
   * import the module. The first capability call throws `atai_missing_api_key`
   * with an actionable message.
   */
  public static fromEnv(
    env: Record<string, string | undefined> = typeof process !== "undefined" ? process.env : {},
    overrides: Omit<AtaiConfig, "apiKey"> = {},
  ): Atai {
    let client: Atai | null = null
    let clientKey: string | undefined
    const resolve = (): Atai => {
      const current = env.ATAI_API_KEY
      if (!current) {
        throw new AtaiError(
          "atai_missing_api_key",
          "ATAI_API_KEY is not set. Add it to the server environment (and your deployment secret manager), then restart or redeploy.",
        )
      }
      if (!client || clientKey !== current) {
        client = new Atai({ apiKey: current, ...overrides })
        clientKey = current
      }
      return client
    }
    return new Proxy({} as Atai, {
      get(_target, prop) {
        if (prop === "isConfigured") return () => Boolean(env.ATAI_API_KEY)
        // `then` makes an object look like a thenable; a proxy must not.
        if (prop === "then") return undefined
        return Reflect.get(resolve(), prop)
      },
    })
  }

  /** Create a client, returning null instead of throwing on bad configuration. */
  public static tryCreate(config: AtaiConfig): Atai | null {
    try {
      return new Atai(config)
    } catch (e) {
      if (e instanceof AtaiError) return null
      throw e
    }
  }

  /** True when this client has a usable key (false for an unconfigured lazy client). */
  public isConfigured(): boolean {
    return true
  }

  /** Atai AI capability (`ai.text` operations). */
  public readonly ai: AiCapability

  /** Atai voice capability (`ai.speak` operations). */
  public readonly voice: VoiceCapability

  /** Atai search capability (`search.web` operations). */
  public readonly search: SearchCapability

  /** Atai web capability (`web.scrape` operations). */
  public readonly web: WebCapability

  /** Atai email capability (`email` operations). */
  public readonly email: EmailCapability

  /** Atai notifications capability (`notifications` operations). */
  public readonly notifications: NotificationsCapability

  /** Atai maps capability (`maps` operations). */
  public readonly maps: MapsCapability

  /** Atai calendar capability (`calendar` operations). */
  public readonly calendar: CalendarCapability

  /** Atai vectors capability (`vectors` operations). */
  public readonly vectors: VectorsCapability

  /** Atai database capability (`db` operations). */
  public readonly db: DatabaseCapability

  /** Atai payments capability (`payments` operations). */
  public readonly payments: PaymentsCapability

  /** Atai analytics capability (`analytics` operations). */
  public readonly analytics: AnalyticsCapability

  /** Atai health capability (connectivity/credential status check). */
  public readonly health: HealthCapability

  constructor(config: AtaiConfig) {
    // Validate once, at construction; requests can never change the
    // credential or the runtime origin afterwards.
    const resolved = resolveConfig(config)
    this.ai = new AiCapability(resolved)
    this.voice = new VoiceCapability(resolved)
    this.search = new SearchCapability(resolved)
    this.web = new WebCapability(resolved)
    this.email = new EmailCapability(resolved)
    this.notifications = new NotificationsCapability(resolved)
    this.maps = new MapsCapability(resolved)
    this.calendar = new CalendarCapability(resolved)
    this.vectors = new VectorsCapability(resolved)
    this.db = new DatabaseCapability(resolved)
    this.payments = new PaymentsCapability(resolved)
    this.analytics = new AnalyticsCapability(resolved)
    this.health = new HealthCapability(resolved)
  }
}
