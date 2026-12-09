/**
 * The one visibility filter for the business knowledge base.
 *
 * Shared documents belong to the business. A saved conversation is private to
 * the member who synced it, so the same filter is applied to documents, chunks
 * and counts. A query that forgets it would leak another member's transcript.
 *
 * @module lib/connected-business/knowledge/scope
 */
export function knowledgeScopeFilter(businessId: string, userId: string): Record<string, unknown> {
  return {
    businessId,
    $or: [
      { visibility: "business" },
      { visibility: "private", ownerUserId: userId },
    ],
  }
}
