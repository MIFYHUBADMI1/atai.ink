import "server-only"

/**
 * Best-effort notification that a package was bought.
 *
 * The expert post is an operational promise, so the purchase has to reach a
 * human. The admin page (`/admin/growth-packages`) is the canonical queue;
 * email is a courtesy layer and must never fail a purchase.
 */

import { usersCol } from "@/lib/db/collections"
import { emailButton, emailNote, emailParagraph, emailMetaTable, escapeHtml, renderEmailShell } from "@/lib/email/layout"
import { sendMail } from "@/lib/email/mailer"
import { getAppUrl } from "@/lib/env"
import { logger } from "@/lib/logging/logger"
import type { GrowthPackagePurchaseDoc } from "@/lib/types/growth-packages"

export async function notifyPackagePurchase(purchase: GrowthPackagePurchaseDoc, input: { businessId: string }) {
  try {
    const admins = await (await usersCol())
      .find({ isAdmin: true }, { projection: { email: 1 } })
      .limit(10)
      .toArray()
    if (admins.length === 0) return

    const link = `${getAppUrl()}/admin/growth-packages`
    const due = purchase.expertPostDueAt
      ? new Date(purchase.expertPostDueAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })
      : "not included"
    const subject = `Growth package purchased: ${purchase.packageName}`

    const bodyHtml = [
      emailParagraph(escapeHtml(`A business bought ${purchase.packageName}.`)),
      emailMetaTable([
        { label: "Business", value: input.businessId },
        { label: "Package", value: purchase.packageName },
        { label: "Credits charged", value: purchase.creditsPrice.toLocaleString() },
        { label: "Post credits", value: String(purchase.blogPostCredits) },
        { label: "Expert post due", value: due },
      ]),
      purchase.expertPostIncluded
        ? emailParagraph(
            escapeHtml(
              "One expert-written article is owed. It is due within the packaged window and must be published to the Atai blog.",
            ),
          )
        : "",
      emailButton(link, "Open the package queue"),
      emailNote("Admin notification for growth package purchases."),
    ].join("")

    for (const admin of admins) {
      if (!admin.email) continue
      try {
        await sendMail({
          to: admin.email,
          subject,
          html: renderEmailShell({
            title: subject,
            preheader: subject,
            eyebrow: "Admin",
            heading: subject,
            bodyHtml,
            footerNote: "Admin notification for growth package purchases.",
          }),
          text: `${subject}. Credits: ${purchase.creditsPrice}. Expert post due: ${due}. Review: ${link}`,
        })
      } catch (error) {
        logger.warn("growth.packages", "admin notification email failed", {
          purchaseId: purchase.id,
          error: error instanceof Error ? error.message : String(error),
        })
      }
    }
  } catch (error) {
    logger.warn("growth.packages", "admin lookup for notification failed", {
      purchaseId: purchase.id,
      error: error instanceof Error ? error.message : String(error),
    })
  }
}
