/**
 * Atai SDK — Analytics capability.
 *
 * Provider-neutral product analytics (`analytics`/`track`, `summary`, `funnel`,
 * `retention`, `timeline`, `query`).
 * Events are scoped to the project behind the API key and stay inside Atai — the
 * application never learns which storage runs behind the runtime, and no
 * third-party analytics key is ever needed.
 *
 * @module capabilities/analytics
 */
import type { ResolvedConfig } from "../config.js";
import type { AnalyticsFunnelInput, AnalyticsFunnelResult, AnalyticsQueryInput, AnalyticsQueryResult, AnalyticsRetentionInput, AnalyticsRetentionResult, AnalyticsSummaryInput, AnalyticsSummaryResult, AnalyticsTimelineInput, AnalyticsTimelineResult, AnalyticsTrackInput, AnalyticsTrackResult, AtaiRequestOptions } from "../types.js";
/** The Atai analytics capability. Exposed as `atai.analytics` on the client. */
export declare class AnalyticsCapability {
    private readonly config;
    constructor(config: ResolvedConfig);
    /** Record a batch of product-analytics events (`analytics`/`track`). */
    track(input: AnalyticsTrackInput, options?: AtaiRequestOptions): Promise<AnalyticsTrackResult>;
    /**
     * Link an anonymous browser visitor to a known user. Records one
     * `identify` event carrying both ids, so conversions sent later with the
     * same `userId` join the page views recorded with the same `visitorId`.
     */
    identify(input: {
        userId: string;
        visitorId?: string;
        sessionId?: string;
    }, options?: AtaiRequestOptions): Promise<AnalyticsTrackResult>;
    /** Read a retention/activity summary for this project (`analytics`/`summary`). */
    summary(input?: AnalyticsSummaryInput, options?: AtaiRequestOptions): Promise<AnalyticsSummaryResult>;
    /** Measure how many visitors reach each step of a flow (`analytics`/`funnel`). */
    funnel(input: AnalyticsFunnelInput, options?: AtaiRequestOptions): Promise<AnalyticsFunnelResult>;
    /** Cohort retention by day or week (`analytics`/`retention`). */
    retention(input?: AnalyticsRetentionInput, options?: AtaiRequestOptions): Promise<AnalyticsRetentionResult>;
    /** Recent sessions, event by event (`analytics`/`timeline`). */
    timeline(input?: AnalyticsTimelineInput, options?: AtaiRequestOptions): Promise<AnalyticsTimelineResult>;
    /** Raw normalized events for an export (`analytics`/`query`). */
    query(input?: AnalyticsQueryInput, options?: AtaiRequestOptions): Promise<AnalyticsQueryResult>;
    private executeRead;
}
//# sourceMappingURL=analytics.d.ts.map