/**
 * Standalone ID helper. Kept in its own module (rather than store.ts) so
 * both store.ts and mongo-store.ts can import it without creating a
 * circular dependency between the DataStore interface and its
 * implementation.
 *
 * Prefers Web Crypto (`randomUUID`, then `getRandomValues`). The final
 * fallback is a timestamp plus a monotonic counter rather than `Math.random()`:
 * these ids can reach external calls (for example an analytics event), and a
 * cryptographically weak source there is a real concern.
 */
let fallbackCounter = 0

export function cryptoId() {
  const webCrypto = globalThis.crypto
  if (webCrypto?.randomUUID) return webCrypto.randomUUID()
  if (webCrypto?.getRandomValues) {
    const bytes = webCrypto.getRandomValues(new Uint8Array(16))
    return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("")
  }
  fallbackCounter = (fallbackCounter + 1) % 0xffffff
  return `id_${Date.now().toString(36)}${fallbackCounter.toString(36)}`
}
