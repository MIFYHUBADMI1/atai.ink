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
import { AiCapability } from "./capabilities/ai.js";
import { VoiceCapability } from "./capabilities/voice.js";
import { SearchCapability } from "./capabilities/search.js";
import { WebCapability } from "./capabilities/web.js";
import { EmailCapability } from "./capabilities/email.js";
import { NotificationsCapability } from "./capabilities/notifications.js";
import { MapsCapability } from "./capabilities/maps.js";
import { CalendarCapability } from "./capabilities/calendar.js";
import { VectorsCapability } from "./capabilities/vectors.js";
import { DatabaseCapability } from "./capabilities/database.js";
import { PaymentsCapability } from "./capabilities/payments.js";
import { AnalyticsCapability } from "./capabilities/analytics.js";
import { HealthCapability } from "./capabilities/health.js";
import type { AtaiConfig } from "./types.js";
export declare class Atai {
    /** The SDK version, also sent as `x-atai-sdk-version`. */
    static readonly version = "1.1.1";
    /**
     * Create a client from `ATAI_API_KEY` without validating at import time.
     *
     * The returned client is lazy: constructing it never throws when the key is
     * missing, so a Next.js build, a preview, a test or a keyless environment can
     * import the module. The first capability call throws `atai_missing_api_key`
     * with an actionable message.
     */
    static fromEnv(env?: Record<string, string | undefined>, overrides?: Omit<AtaiConfig, "apiKey">): Atai;
    /** Create a client, returning null instead of throwing on bad configuration. */
    static tryCreate(config: AtaiConfig): Atai | null;
    /** True when this client has a usable key (false for an unconfigured lazy client). */
    isConfigured(): boolean;
    /** Atai AI capability (`ai.text` operations). */
    readonly ai: AiCapability;
    /** Atai voice capability (`ai.speak` operations). */
    readonly voice: VoiceCapability;
    /** Atai search capability (`search.web` operations). */
    readonly search: SearchCapability;
    /** Atai web capability (`web.scrape` operations). */
    readonly web: WebCapability;
    /** Atai email capability (`email` operations). */
    readonly email: EmailCapability;
    /** Atai notifications capability (`notifications` operations). */
    readonly notifications: NotificationsCapability;
    /** Atai maps capability (`maps` operations). */
    readonly maps: MapsCapability;
    /** Atai calendar capability (`calendar` operations). */
    readonly calendar: CalendarCapability;
    /** Atai vectors capability (`vectors` operations). */
    readonly vectors: VectorsCapability;
    /** Atai database capability (`db` operations). */
    readonly db: DatabaseCapability;
    /** Atai payments capability (`payments` operations). */
    readonly payments: PaymentsCapability;
    /** Atai analytics capability (`analytics` operations). */
    readonly analytics: AnalyticsCapability;
    /** Atai health capability (connectivity/credential status check). */
    readonly health: HealthCapability;
    constructor(config: AtaiConfig);
}
//# sourceMappingURL=client.d.ts.map