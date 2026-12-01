/**
 * Atai SDK — public types.
 *
 * These types mirror the Atai Runtime API contract (Phase 2/5/6) in
 * provider-neutral vocabulary. The SDK never exposes provider-specific
 * shapes: if Atai changes its underlying provider, these types keep
 * generated applications stable.
 *
 * @module types
 */
/** Opt-in retry policy for transient failures. Defaults to no automatic retry. */
export interface AtaiRetryConfig {
    /** Extra attempts after the first (0–5). Default 0. */
    attempts?: number;
    /** First backoff delay in milliseconds. Default 250. */
    baseDelayMs?: number;
    /** Maximum backoff delay in milliseconds. Default 4000. */
    maxDelayMs?: number;
    /** Add full jitter to each delay. Default true. */
    jitter?: boolean;
}
/** Configuration for constructing an Atai client. */
export interface AtaiConfig {
    /**
     * Atai Runtime API key (`atai_<environment>_<secret>`). This is the
     * credential a generated application uses to authenticate with Atai —
     * never a provider credential. A publishable (`_pk_`) key is refused:
     * server reads require the runtime key.
     */
    apiKey: string;
    /**
     * Atai Runtime API base URL. Defaults to Atai's production runtime
     * origin. Configuration-level only: individual requests can never
     * redirect traffic to another host. `http:` is accepted only for
     * localhost.
     */
    baseUrl?: string;
    /** Per-request timeout in milliseconds. Health defaults to 5s, others 60s. */
    timeoutMs?: number;
    /** Opt-in retry policy for 429/5xx/network/timeout failures. */
    retry?: AtaiRetryConfig;
    /** Injectable fetch (tests, proxies). Defaults to the global `fetch`. */
    fetch?: typeof fetch;
}
/** Roles supported by the Atai AI chat operation. */
export type AiRole = "user" | "assistant" | "system";
/** One conversation message in provider-neutral form. */
export interface AiMessage {
    role: AiRole;
    /** Message text (1–100,000 characters per the runtime contract). */
    content: string;
}
/**
 * Input for `atai.ai.chat()`. Mirrors the runtime `ai.text`/`chat`
 * operation input exactly — the SDK serializes this verbatim.
 */
export interface AiChatInput {
    /** Conversation in provider-neutral form (1–128 messages). */
    messages: AiMessage[];
    /**
     * Optional caller-selected model identifier (e.g. "openai/gpt-5.2").
     * When omitted, Atai's configured default model is used.
     */
    model?: string;
    temperature?: number;
    top_p?: number;
    max_tokens?: number;
    /** Stop sequence(s) — a single string or up to 4 strings. */
    stop?: string | string[];
    frequency_penalty?: number;
    presence_penalty?: number;
    seed?: number;
}
/** Token usage reported for one AI operation (safe numeric metadata). */
export interface AiUsage {
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
    /** Provider-reported cost in USD, when the provider supplied one. */
    cost?: number;
}
/**
 * Normalized result of one AI chat operation. Provider-neutral: the
 * application never sees a provider wire format.
 */
export interface AiChatResult {
    /** Non-secret correlation id for the generation. */
    id: string;
    /** The model Atai actually used (may differ from the requested one). */
    model: string;
    /** Assistant text content. */
    content: string;
    /** Normalized finish reason (e.g. "stop", "length") or null. */
    finishReason: string | null;
    usage?: AiUsage;
}
/** Envelope the Runtime API returns for every success (`ok: true`). */
export interface RuntimeEnvelope<T> {
    ok: true;
    data: {
        requestId: string;
        capability: string;
        operation: string;
        data: T;
    };
}
/** Envelope the Runtime API returns for every failure (`ok: false`). */
export interface RuntimeErrorEnvelope {
    ok: false;
    error: {
        code: string;
        message: string;
    };
    /** Present when the runtime can correlate the failure. */
    requestId?: string;
}
/** Anything the Runtime API might return at HTTP level. */
export type RuntimeEnvelopeResult<T> = RuntimeEnvelope<T> | RuntimeErrorEnvelope;
/**
 * Per-call options. Deliberately narrow: no `baseUrl`, no credentials.
 * Cancellation uses the standard `AbortSignal`.
 */
export interface AtaiRequestOptions {
    /** Cancel the in-flight request when the environment supports it. */
    signal?: AbortSignal;
    /** Override the client timeout for this call (0 disables it). */
    timeoutMs?: number;
    /**
     * Caller-supplied idempotency key, sent as `Idempotency-Key`. With a key,
     * transient failures can be retried safely even for non-GET calls.
     */
    idempotencyKey?: string;
}
/** Input for `atai.voice.synthesize()`. */
export interface VoiceSynthesizeInput {
    /** Text to synthesize (1–5,000 characters per the runtime contract). */
    text: string;
    /** Optional voice identifier; Atai's configured default voice is used when omitted. */
    voiceId?: string;
    /** Optional voice model from the runtime allowlist. */
    model?: string;
}
/** Normalized result of one voice synthesis (audio arrives base64-encoded). */
export interface VoiceSynthesizeResult {
    audioBase64: string;
    mimeType: string;
    voiceId: string;
    modelId: string;
    characters: number;
}
export interface SearchWebInput {
    query: string;
    limit?: number;
}
export interface WebSearchResultItem {
    title: string;
    url: string;
    description?: string;
}
export interface SearchWebResult {
    results: WebSearchResultItem[];
    creditsUsed?: number;
}
export interface WebScrapeInput {
    /** Absolute public http(s) URL to scrape. */
    url: string;
}
export interface WebScrapeResult {
    url: string;
    title?: string;
    markdown?: string;
    links?: string[];
    truncated?: boolean;
    creditsUsed?: number;
}
export interface EmailSendInput {
    to: string[];
    subject: string;
    text?: string;
    html?: string;
    replyTo?: string;
}
export interface EmailSendResult {
    id: string;
}
export interface NotificationSendInput {
    /** Realtime channel/topic the application's clients subscribe to. */
    channel: string;
    /** Event name clients listen for. Defaults to "notification". */
    event?: string;
    title: string;
    body: string;
    /** Optional structured payload delivered alongside title/body. */
    data?: Record<string, unknown>;
    /** Send on a private channel (subscribers must be authenticated). */
    private?: boolean;
}
export interface NotificationSendResult {
    /** Fully-qualified topic after project scoping — safe to share with clients. */
    channel: string;
    event: string;
    /** True when the runtime accepted the broadcast. */
    accepted: boolean;
}
export interface MapsGeocodeInput {
    query: string;
    limit?: number;
    country?: string;
    language?: string;
}
export interface MapsReverseGeocodeInput {
    longitude: number;
    latitude: number;
    limit?: number;
}
export interface PlaceResult {
    id: string;
    name: string;
    formattedAddress?: string;
    latitude: number;
    longitude: number;
}
export interface MapsResult {
    results: PlaceResult[];
}
export interface CalendarListBookingsInput {
    /** Maximum number of bookings to return (1–50). */
    limit?: number;
    /** Filter by booking status. */
    status?: "upcoming" | "past" | "cancelled";
}
/** One booking as the runtime returns it (safe metadata only). */
export interface CalendarBooking {
    id: string;
    uid: string;
    title?: string;
    start: string;
    end?: string;
    status?: string;
    attendeeEmail?: string;
    attendeeName?: string;
    location?: string;
}
export interface CalendarListBookingsResult {
    bookings: CalendarBooking[];
}
export interface CalendarCreateBookingInput {
    /** UTC start timestamp (ISO 8601), e.g. "2026-10-01T09:00:00Z". */
    start: string;
    /** Event type to book (the platform default is used when omitted). */
    eventTypeId?: number;
    attendee: {
        name: string;
        email: string;
        /** IANA timezone, e.g. "America/New_York". */
        timeZone?: string;
        /** E.164 phone number for SMS-reminder event types. */
        phoneNumber?: string;
        language?: string;
    };
    /** Safe scalar metadata only. */
    metadata?: Record<string, string | number | boolean>;
}
export type CalendarCreateBookingResult = CalendarBooking;
export interface VectorUpsertInput {
    vectors: Array<{
        id: string;
        values: number[];
        metadata?: Record<string, unknown>;
    }>;
}
export interface VectorUpsertResult {
    count: number;
}
export interface VectorSearchInput {
    vector: number[];
    topK?: number;
    filter?: Record<string, unknown>;
}
export interface VectorMatch {
    id: string;
    score: number;
    metadata?: Record<string, unknown>;
}
export interface VectorSearchResult {
    matches: VectorMatch[];
    count: number;
}
export interface VectorDeleteInput {
    ids: string[];
}
export interface VectorDeleteResult {
    count: number;
}
export interface DbQueryInput {
    tableName: string;
    filter?: Record<string, unknown>;
    limit?: number;
    skip?: number;
    sortBy?: string;
    sortDirection?: "asc" | "desc";
}
export interface DbQueryResult {
    records: unknown[];
    total?: number;
}
export interface DbCreateInput {
    tableName: string;
    data: Record<string, unknown>;
}
export interface DbCreateResult {
    record: Record<string, unknown>;
    id?: string;
}
export interface DbEditInput {
    tableName: string;
    recordId: string;
    data: Record<string, unknown>;
}
export interface DbEditResult {
    record: Record<string, unknown>;
    id?: string;
}
export interface DbDeleteInput {
    tableName: string;
    recordId: string;
}
export interface DbDeleteResult {
    success: true;
}
/**
 * Normalized result of the runtime health check (`atai.health.check()`).
 * Safe metadata only — never includes the API key or provider details.
 */
export interface AtaiHealthResult {
    /** "operational" — the runtime authenticated the key and responded. */
    status: string;
    /** Non-secret correlation ID for support/debugging. */
    requestId: string;
    /** Safe identity metadata derived server-side from the key record. */
    identity: {
        projectId: string;
        environment: string;
        apiKeyId: string;
        scopes: string[];
    };
    /** Credential status as evaluated by the runtime. */
    key: {
        status: string;
        /** Epoch ms of the last authenticated call, when the runtime reports it. */
        lastUsedAt?: number;
    };
    /** The runtime's documented request-lifecycle stage names (static, not per-request). */
    lifecycle: string[];
}
export interface PaymentsCreateCheckoutInput {
    /**
     * Checkout line items. Dodo bills catalog products: each item should carry
     * a `productId` (`pdt_…`) created in your Dodo account — `price`/`name` are
     * informational and the charged amount comes from the product itself.
     */
    items: Array<{
        /** Dodo product id to charge. Required unless the platform default is configured. */
        productId?: string;
        name?: string;
        quantity?: number;
        /** Informational — Dodo bills the product's own price. */
        price?: number;
    }>;
    idempotencyKey?: string;
    successUrl?: string;
    cancelUrl?: string;
    customerEmail?: string;
    currency?: string;
    metadata?: Record<string, string>;
}
export interface PaymentsCreateCheckoutResult {
    checkoutId: string;
    checkoutUrl: string;
    status: string;
}
export interface PaymentsCreateSubscriptionInput {
    /** Dodo product id the recurring plan bills. */
    productId: string;
    quantity?: number;
    customer: {
        email: string;
        name: string;
    };
    /** Dodo requires at least the two-letter country code. */
    billing: {
        country: string;
        city?: string;
        state?: string;
        street?: string;
        zipcode?: string;
    };
    returnUrl?: string;
    metadata?: Record<string, string | number | boolean>;
}
export interface PaymentsCreateSubscriptionResult {
    subscriptionId: string;
    paymentId: string;
    /** Hosted payment link for the customer's first payment (when provided). */
    paymentLink: string | null;
    /** Recurring pre-tax amount in the plan currency's minor units. */
    recurringPreTaxAmount: number | null;
}
export interface PaymentsListPaymentsInput {
    /** 1–100 per page (server clamps). */
    limit?: number;
    status?: "succeeded" | "failed" | "cancelled" | "processing" | "requires_customer_action" | "requires_merchant_action" | "requires_payment_method" | "requires_confirmation" | "requires_capture" | "partially_captured" | "partially_captured_and_capturable";
    subscriptionId?: string;
    customerId?: string;
}
export interface PaymentsPaymentListItem {
    paymentId: string;
    /** Gross amount in minor units, as the provider reports it. */
    amount: number | null;
    currency: string | null;
    status: string;
    /** Epoch-ms (null when the provider omits it). */
    createdAt: number | null;
    subscriptionId: string | null;
    customerEmail: string | null;
    metadata: Record<string, string | number | boolean>;
}
export interface PaymentsListPaymentsResult {
    payments: PaymentsPaymentListItem[];
    /** True when the page filled the limit — more pages likely exist. */
    pageFull: boolean;
}
export interface PaymentsListPayoutsInput {
    /** 1–100 per page (server clamps). */
    limit?: number;
}
export interface PaymentsPayoutListItem {
    payoutId: string;
    amount: number | null;
    currency: string | null;
    status: string;
    paymentMethod: string | null;
    name: string | null;
    createdAt: number | null;
}
export interface PaymentsListPayoutsResult {
    payouts: PaymentsPayoutListItem[];
}
/** One product-analytics event recorded by the application. */
export interface AnalyticsEventInput {
    /** Provider-neutral event name (e.g. "page_view", "signup", "add_to_cart"). */
    name: string;
    /**
     * What kind of interaction this is. The browser collector sends `page_view`,
     * `click` and `page_leave`; anything the app names itself is `custom`.
     * Omitted means `custom` (or `page_view` for a `page_view` name).
     */
    kind?: "page_view" | "click" | "page_leave" | "session_start" | "conversion" | "custom";
    /** Stable anonymous visitor identifier (e.g. a localStorage id), when known. */
    visitorId?: string;
    /**
     * Known end user for this event (your own user id). Unlike `visitorId` it is
     * an identity, not a device: send it from the server once the person signs in
     * so conversions join the page views that led to them.
     */
    userId?: string;
    /**
     * Optional per-event idempotency id. Retrying a batch with the same ids lets
     * the runtime drop events it already stored instead of double-counting.
     */
    eventId?: string;
    /** One visit (30-minute idle window), so pages can be counted per session. */
    sessionId?: string;
    /** Route or full URL; grouped server-side (`/orders/123` → `/orders/:id`). */
    path?: string;
    /** Referring page URL; the full URL is cleaned and its host kept. */
    referrer?: string;
    /** Campaign parameters, parsed from the landing URL or sent explicitly. */
    utm?: {
        source?: string;
        medium?: string;
        campaign?: string;
        term?: string;
        content?: string;
    };
    /** The visitor's first attributed touch, persisted by the browser snippet. */
    firstTouch?: {
        referrer?: string;
        referrerHost?: string;
        landingPath?: string;
        channel?: string;
        utm?: {
            source?: string;
            medium?: string;
            campaign?: string;
            term?: string;
            content?: string;
        };
        timestamp?: number;
    };
    /** Coarse geography supplied by a trusted server; never an IP address. */
    geo?: {
        country?: string;
        region?: string;
        city?: string;
    };
    /** Coarse device class; a value the server does not recognise is dropped. */
    device?: "mobile" | "tablet" | "desktop";
    /** Time spent on the page before leaving, for a `page_leave` event. */
    durationMs?: number;
    /** Furthest scroll position on the page, 0–100. */
    scrollDepth?: number;
    /** Form lifecycle, so abandonment is visible without recording field values. */
    form?: {
        id?: string;
        step?: string;
        status?: "start" | "submit" | "abandon" | "error";
    };
    /** Three or more rapid clicks on the same target. */
    rageClick?: boolean;
    /** A click that produced no navigation or visible change. */
    deadClick?: boolean;
    /** Normalized click position for a click heatmap, 0–100 on each axis. */
    clickPosition?: {
        xPct: number;
        yPct: number;
    };
    /** Revenue in minor units (cents) for a conversion event. */
    revenue?: {
        amount: number;
        currency: string;
    };
    /** What was pressed, for a `click` event. Never include input values. */
    element?: {
        role?: string;
        label?: string;
    };
    /** Bounded scalar app data attached to the event (no secrets, no nested objects). */
    properties?: Record<string, string | number | boolean>;
    /** When the event occurred (epoch ms). Defaults to server time when omitted. */
    timestamp?: number;
}
/** Input for `atai.analytics.track()` — a batch of 1–100 events. */
export interface AnalyticsTrackInput {
    events: AnalyticsEventInput[];
    /**
     * Batch-level idempotency key. Safe to reuse when retrying the same batch;
     * it is sent as `Idempotency-Key`.
     */
    idempotencyKey?: string;
}
export interface AnalyticsTrackResult {
    /** How many events the runtime persisted. */
    accepted: number;
    /** How many were dropped as duplicates or invalid, when reported. */
    rejected?: number;
}
/** Input for `atai.analytics.summary()`. */
export interface AnalyticsSummaryInput {
    /** Look-back window in days (1–90). Defaults to 7. */
    windowDays?: number;
}
export interface AnalyticsTopEvent {
    name: string;
    count: number;
    /** Distinct visitors who recorded the event, when the runtime reports it. */
    visitors?: number;
}
export interface AnalyticsDailyBucket {
    /** UTC calendar day (YYYY-MM-DD). */
    date: string;
    /** Page views that day. */
    pageViews: number;
    /** Every event that day, not only page views. */
    events: number;
    sessions: number;
    visitors: number;
}
export interface AnalyticsPageStat {
    path: string;
    views: number;
    visitors: number;
    /** Sessions that ended on this page. */
    exits: number;
    /** Median time spent on the page, when page-leave events reported it. */
    medianMs?: number;
}
export interface AnalyticsClickStat {
    label: string;
    role?: string;
    path: string;
    count: number;
}
export interface AnalyticsJourney {
    /** Up to three consecutive pages, in order. */
    steps: string[];
    sessions: number;
}
/** Normalized product summary for the project behind the API key. */
export interface AnalyticsSummaryResult {
    windowDays: number;
    /** Start of the window (epoch ms). */
    since: number;
    /** True when the read hit its event cap; numbers are a floor. */
    sampled: boolean;
    /** Every usable event in the window. */
    totalEvents: number;
    pageViews: number;
    sessions: number;
    uniqueVisitors: number;
    returningVisitors: number;
    newVisitors: number;
    pagesPerSession: number;
    /** Share of sessions that ended after a single page view (0–1). */
    bounceRate: number;
    /** Median active time in a session, when page-leave events reported it. */
    medianSessionMs?: number;
    topEvents: AnalyticsTopEvent[];
    topPages: AnalyticsPageStat[];
    entryPages: Array<{
        path: string;
        sessions: number;
    }>;
    exitPages: Array<{
        path: string;
        sessions: number;
    }>;
    topClicks: AnalyticsClickStat[];
    daily: AnalyticsDailyBucket[];
    devices: Array<{
        device: string;
        sessions: number;
    }>;
    referrers: Array<{
        host: string;
        sessions: number;
    }>;
    /** Sessions that arrived with no external referrer (typed, bookmarked, app). */
    directSessions: number;
    journeys: AnalyticsJourney[];
    /** Every event name and its count, including page_view/click/page_leave. */
    eventCounts: AnalyticsTopEvent[];
    customEvents: AnalyticsTopEvent[];
    /** Events the app recorded with `kind: "conversion"`. */
    conversions: AnalyticsTopEvent[];
    signals: string[];
    channels: AnalyticsAttributionStat[];
    firstTouchChannels: AnalyticsAttributionStat[];
    campaigns: AnalyticsCampaignStat[];
    referrerUrls: AnalyticsReferrerUrlStat[];
    geo: {
        countries: AnalyticsGeoStat[];
        regions: AnalyticsGeoStat[];
        cities: AnalyticsGeoStat[];
    };
    revenue: AnalyticsRevenueSummary;
    conversionStats: AnalyticsConversionStat[];
    uniqueConverters: number;
    conversionRate: number;
    scroll: AnalyticsScrollStat;
    forms: AnalyticsFormStat[];
    engagement: AnalyticsEngagement;
    heatmap: AnalyticsHeatmapCell[];
    intent: AnalyticsIntent;
}
export interface AnalyticsAttributionStat {
    channel: string;
    sessions: number;
    visitors: number;
}
export interface AnalyticsCampaignStat {
    source?: string;
    medium?: string;
    campaign?: string;
    channel: string;
    sessions: number;
    visitors: number;
}
export interface AnalyticsReferrerUrlStat {
    host: string;
    url: string;
    sessions: number;
    visitors: number;
}
export interface AnalyticsGeoStat {
    name: string;
    sessions: number;
    visitors: number;
}
export interface AnalyticsRevenueSummary {
    totalMinor?: number;
    currency?: string;
    byCurrency: Array<{
        currency: string;
        totalMinor: number;
        conversions: number;
    }>;
    averageOrderValueMinor?: number;
}
export interface AnalyticsConversionStat {
    name: string;
    count: number;
    visitors: number;
    revenueMinor: number;
    currency?: string;
}
export interface AnalyticsScrollStat {
    samples: number;
    averageDepth?: number;
    p50Depth?: number;
    p90Depth?: number;
    byPage: Array<{
        path: string;
        samples: number;
        averageDepth: number;
    }>;
}
export interface AnalyticsFormStat {
    id: string;
    started: number;
    submitted: number;
    abandoned: number;
    errors: number;
    completionRate: number;
}
export interface AnalyticsEngagement {
    rageClicks: number;
    deadClicks: number;
    topRageTargets: Array<{
        label: string;
        path: string;
        count: number;
    }>;
    topDeadTargets: Array<{
        label: string;
        path: string;
        count: number;
    }>;
}
export interface AnalyticsHeatmapCell {
    path: string;
    xPct: number;
    yPct: number;
    count: number;
}
export interface AnalyticsIntent {
    averageScore: number;
    high: number;
    medium: number;
    low: number;
}
export interface AnalyticsFunnelInput {
    windowDays?: number;
    steps: Array<{
        type: "page" | "event";
        value: string;
    }>;
    scope?: "session" | "visitor";
    filters?: AnalyticsFilter;
}
export interface AnalyticsFilter {
    path?: string;
    event?: string;
    device?: "mobile" | "tablet" | "desktop";
    channel?: string;
    country?: string;
    referrerHost?: string;
    userId?: string;
    visitorId?: string;
    sessionId?: string;
}
export interface AnalyticsFunnelStepResult {
    index: number;
    label: string;
    reached: number;
    conversionRate: number;
    dropped: number;
    dropOffRate: number;
}
export interface AnalyticsFunnelResult {
    steps: AnalyticsFunnelStepResult[];
    overallConversionRate: number;
    scope: "session" | "visitor";
    sampled: boolean;
}
export interface AnalyticsRetentionInput {
    windowDays?: number;
    unit?: "day" | "week";
    periods?: number;
    filters?: AnalyticsFilter;
}
export interface AnalyticsRetentionResult {
    unit: "day" | "week";
    periods: number;
    cohorts: Array<{
        cohort: string;
        users: number;
        retained: number[];
    }>;
    sampled: boolean;
}
export interface AnalyticsTimelineInput {
    windowDays?: number;
    limit?: number;
    filters?: AnalyticsFilter;
}
export interface AnalyticsTimelineResult {
    sessions: Array<{
        sessionId: string;
        visitorId?: string;
        userId?: string;
        startedAt: number;
        endedAt: number;
        channel?: string;
        intentScore: number;
        events: Array<{
            name: string;
            kind: string;
            path?: string;
            timestamp: number;
            revenueMinor?: number;
            currency?: string;
        }>;
    }>;
}
export interface AnalyticsQueryInput {
    windowDays?: number;
    limit?: number;
    filters?: AnalyticsFilter;
}
export interface AnalyticsQueryResult {
    sampled: boolean;
    events: Array<Record<string, unknown>>;
}
//# sourceMappingURL=types.d.ts.map