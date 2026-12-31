import { isBenignDisconnect } from "@/lib/server/benign-disconnect"
import { probeAtaiConnection } from "@/lib/atai/analytics"

process.on("uncaughtException", (error) => {
  if (isBenignDisconnect(error)) return
})

process.on("unhandledRejection", (reason) => {
  if (isBenignDisconnect(reason)) return
})

// Confirm this deployment's connection to Atai once at boot. The first
// authenticated call is what Atai records as the business handshake; it is a
// no-op when ATAI_API_KEY is unset and never throws.
void probeAtaiConnection()
