import {
  emailButton,
  emailCodeBlock,
  emailMetaTable,
  emailNote,
  emailParagraph,
  emailSectionLabel,
  emailStatGrid,
  emailStrong,
  renderEmailShell,
  escapeHtml,
  type EmailAccent,
} from "@/lib/email/layout"

/** The agent report uses Atai's orange action colour, not the indigo account accent. */
const AGENT_EMAIL_ACCENT: EmailAccent = {
  primary: "#ea580c",
  primaryDark: "#fb923c",
  soft: "#fff4ed",
  softDark: "#431407",
  softBorder: "#fed7aa",
  softBorderDark: "#7c2d12",
  text: "#9a3412",
  textDark: "#fdba74",
}

const SEVERITY_STYLES = {
  high: { label: "High priority", background: "#fef2f2", border: "#fecaca", text: "#b91c1c" },
  medium: { label: "Medium priority", background: "#fffbeb", border: "#fde68a", text: "#b45309" },
  low: { label: "Low priority", background: "#ecfdf5", border: "#a7f3d0", text: "#047857" },
} as const

function truncate(value: string, max: number): string {
  const clean = value.replace(/\s+/g, " ").trim()
  return clean.length > max ? `${clean.slice(0, max - 1).trimEnd()}…` : clean
}

export function verificationEmail(name: string, verifyUrl: string) {
  const bodyHtml = [
    emailParagraph(`Hey ${emailStrong(name)},`),
    emailParagraph("Welcome to Atai. Confirm your email to unlock your free credits and start planning the business you want to run."),
    emailButton(verifyUrl, "Verify email address"),
    emailNote("This link expires in <strong class=\"email-strong\" style=\"color:#18181b;\">24 hours</strong>. If you didn't create this account, you can ignore this email."),
    emailParagraph("<span class=\"email-faint\" style=\"font-size:12px;color:#71717a;\">Your next step: shape the offer, customers, and plan for a business of your own.</span>"),
  ].join("")

  return {
    subject: "Confirm your Atai account",
    html: renderEmailShell({
      title: "Confirm your email",
      preheader: "Confirm your Atai email to finish setting up your account.",
      eyebrow: "Account",
      heading: "Confirm your email",
      bodyHtml,
      footerNote: "This is a transactional email regarding your account.",
    }),
    text: `Hey ${name}, confirm your email: ${verifyUrl} (expires in 24 hours)`,
  }
}

export function referralWelcomeEmail(name: string, referrerName: string, bonusCredits: number) {
  const bonus = bonusCredits.toLocaleString()
  const bodyHtml = [
    emailParagraph(`Hey ${emailStrong(name)},`),
    emailParagraph(
      `${emailStrong(referrerName)} invited you to Atai, and you joined through their referral link. We added ${emailStrong(`${bonus} bonus credits`)} to your account.`,
    ),
    emailParagraph(
      "They are in your balance now. Use them to plan your business, build your first product, or start reaching customers.",
    ),
    emailButton("https://atai.ink/dashboard", "Open my dashboard"),
    emailNote(
      "Referral credits are promotional: they have no cash value and cannot be refunded or transferred.",
    ),
  ].join("")

  return {
    subject: `You received ${bonus} bonus credits from ${referrerName}'s invite`,
    html: renderEmailShell({
      title: "Your referral bonus is in",
      preheader: `You joined Atai through ${referrerName} and received ${bonus} bonus credits.`,
      eyebrow: "Referral",
      heading: "Your referral bonus is in",
      bodyHtml,
      footerNote: "This is a transactional email about your Atai account.",
    }),
    text: `Hey ${name}, ${referrerName} invited you to Atai. We added ${bonus} bonus credits to your account.`,
  }
}

export function passwordResetEmail(name: string, resetUrl: string) {
  const bodyHtml = [
    emailParagraph(`Hey ${emailStrong(name)},`),
    emailParagraph("No worries — it happens to the best of us. Click below to set a new password."),
    emailButton(resetUrl, "Reset password"),
    emailNote("This link expires in <strong class=\"email-strong\" style=\"color:#18181b;\">1 hour</strong>. If you didn't request this, you can safely ignore this email."),
    emailNote("<strong class=\"email-strong\" style=\"color:#18181b;\">Your data stays safe.</strong> Resetting your password won't affect your businesses, plans, credits, or published sites."),
  ].join("")

  return {
    subject: "Reset your Atai password",
    html: renderEmailShell({
      title: "Reset your password",
      preheader: "Reset your Atai password before this link expires.",
      eyebrow: "Security",
      heading: "Reset your password",
      bodyHtml,
      footerNote: "This is a transactional email regarding your account.",
    }),
    text: `Hey ${name}, reset your password: ${resetUrl} (expires in 1 hour)`,
  }
}

export function emailChangeEmail(name: string, newEmail: string, confirmUrl: string) {
  const bodyHtml = [
    emailParagraph(`Hey ${emailStrong(name)},`),
    emailParagraph("We received a request to update your email address."),
    emailCodeBlock(newEmail, "New email address"),
    emailButton(confirmUrl, "Confirm email change"),
    emailNote("This link expires in <strong class=\"email-strong\" style=\"color:#18181b;\">1 hour</strong>. If you didn't request this change, your current email stays the same."),
  ].join("")

  return {
    subject: "Confirm your new email address",
    html: renderEmailShell({
      title: "Confirm your new email",
      preheader: "Confirm the new email address for your Atai account.",
      eyebrow: "Security",
      heading: "Confirm your new email",
      bodyHtml,
      footerNote: "This is a transactional email regarding your account.",
    }),
    text: `Hey ${name}, confirm your email change to ${newEmail}: ${confirmUrl} (expires in 1 hour)`,
  }
}

export function emailAddressChangedEmail(name: string, oldEmail: string, newEmail: string) {
  const bodyHtml = [
    emailParagraph(`Hey ${emailStrong(name)},`),
    emailParagraph("The email address on your Atai account was just changed."),
    emailMetaTable([
      { label: "Previous email", value: oldEmail },
      { label: "New email", value: newEmail },
    ]),
    emailParagraph("If you made this change, no action is needed — you can sign in with the new address."),
    emailNote(
      "If you did not make this change, someone may have access to your account. Contact support immediately at <strong class=\"email-strong\" style=\"color:#18181b;\">hi@atai.ink</strong>.",
    ),
  ].join("")

  return {
    subject: "Your Atai email address was changed",
    html: renderEmailShell({
      title: "Your email address was changed",
      preheader: "The email address on your Atai account was changed.",
      eyebrow: "Security",
      heading: "Your email address was changed",
      bodyHtml,
      footerNote: "This is a transactional security notice regarding your account.",
    }),
    text: `The email on your Atai account changed from ${oldEmail} to ${newEmail}. If this wasn't you, contact hi@atai.ink immediately.`,
  }
}

export function sessionVerificationEmail(name: string, code: string) {
  const bodyHtml = [
    emailParagraph(`Hey ${emailStrong(name)},`),
    emailParagraph(`Your account already has ${emailStrong("2 active sessions")}. Enter this code to verify your new sign-in — your oldest session will be signed out to make room.`),
    emailCodeBlock(code),
    emailMetaTable([
      { label: "Expires in", value: "10 minutes" },
      { label: "Session limit", value: "2 active sessions" },
      { label: "On success", value: "Oldest session signs out" },
    ]),
    emailNote("Didn't request this? Someone may have your password. Change it immediately to secure your account."),
  ].join("")

  return {
    subject: "Your Atai sign-in code",
    html: renderEmailShell({
      title: "Confirm your sign-in",
      preheader: `Your Atai sign-in code is ${code}. Valid for 10 minutes.`,
      eyebrow: "Security",
      heading: "Confirm your sign-in",
      bodyHtml,
      footerNote: "This is a transactional email regarding your account.",
    }),
    text: `Hey ${name}, your Atai sign-in code is ${code} (expires in 10 minutes). If you didn't try to sign in, change your password immediately.`,
  }
}

/**
 * A business was reserved but not proven. The window is real: when it closes,
 * the website becomes connectable by any account, including whoever squatted it.
 */
export function claimExpiryReminderEmail(name: string, hostname: string, hoursLeft: number, verifyUrl: string) {
  const window = hoursLeft <= 1 ? "less than an hour" : `about ${hoursLeft} hours`
  const bodyHtml = [
    emailParagraph(`Hey ${emailStrong(name)},`),
    emailParagraph(
      `You started connecting <strong class="email-strong" style="color:#18181b;">${hostname}</strong> to Atai, but the ownership check is not finished yet.`,
    ),
    emailParagraph(`The reservation lasts ${window} more. After that, the website can be connected by any other Atai account.`),
    emailButton(verifyUrl, "Finish verification"),
    emailNote("All it takes is one meta tag or file on your site. If you have moved on, you can ignore this email — nothing is charged for a business you never verified."),
  ].join("")

  return {
    subject: `${hostname} is reserved for you for ${window} more`,
    html: renderEmailShell({
      title: "Finish verifying your business",
      preheader: `Your claim on ${hostname} expires in ${window}.`,
      eyebrow: "Connected business",
      heading: "Finish verifying your business",
      bodyHtml,
      footerNote: "This is a transactional email about a business you started connecting.",
    }),
    text: `Hey ${name}, ${hostname} is reserved for you for ${window} more. Finish verification: ${verifyUrl}`,
  }
}

/** The window closed. Nothing was deleted — the site is simply free again. */
export function claimReleasedEmail(name: string, hostname: string, reconnectUrl: string) {
  const bodyHtml = [
    emailParagraph(`Hey ${emailStrong(name)},`),
    emailParagraph(
      `The reservation on <strong class="email-strong" style="color:#18181b;">${hostname}</strong> expired because ownership was never confirmed, so it is no longer held for your account.`,
    ),
    emailParagraph("Your business page, your read and your notes are all still there. Reconnecting takes one check."),
    emailButton(reconnectUrl, "Reconnect the business"),
    emailNote("If someone else connects this website first, only they can disconnect it. Reconnecting now keeps it yours."),
  ].join("")

  return {
    subject: `${hostname} was released — reconnect it when you are ready`,
    html: renderEmailShell({
      title: "Your business reservation expired",
      preheader: `${hostname} is no longer reserved for your account.`,
      eyebrow: "Connected business",
      heading: "Your business reservation expired",
      bodyHtml,
      footerNote: "This is a transactional email about a business you started connecting.",
    }),
    text: `Hey ${name}, the reservation on ${hostname} expired. Reconnect it: ${reconnectUrl}`,
  }
}

export function weeklyBusinessSummaryEmail(
  name: string,
  businessName: string,
  input: {
    sessions: number
    pageViews: number
    topPage?: string
    seoScore: number | null
    setupDone: number
    setupTotal: number
    dashboardUrl: string
  },
) {
  const rows = [
    { label: "Sessions", value: input.sessions.toLocaleString() },
    { label: "Page views", value: input.pageViews.toLocaleString() },
    ...(input.topPage ? [{ label: "Most visited page", value: input.topPage }] : []),
    ...(input.seoScore !== null ? [{ label: "SEO score", value: `${input.seoScore}/100` }] : []),
    { label: "Setup", value: `${input.setupDone} of ${input.setupTotal} steps` },
  ]
  const bodyHtml = [
    emailParagraph(`Hey ${emailStrong(name)},`),
    emailParagraph(`Here is the week for ${emailStrong(businessName)}, from what Atai could actually observe.`),
    emailMetaTable(rows),
    emailButton(input.dashboardUrl, "Open the business"),
    emailNote(
      "These numbers come from the Atai snippet and the latest audit. If a card is empty, the site has not sent that signal yet. Turn this email off in Settings → Notifications.",
    ),
  ].join("")
  return {
    subject: `Your week at ${businessName}`,
    html: renderEmailShell({
      title: `Your week at ${businessName}`,
      preheader: `Sessions, page views and setup progress for ${businessName}.`,
      eyebrow: "Weekly summary",
      heading: `Your week at ${businessName}`,
      bodyHtml,
      footerNote: "You are receiving this because weekly summaries are on for this business.",
    }),
    text: `Hey ${name}, here is the week for ${businessName}: ${input.sessions} sessions, ${input.pageViews} page views${input.topPage ? `, top page ${input.topPage}` : ""}${input.seoScore !== null ? `, SEO score ${input.seoScore}/100` : ""}. Setup: ${input.setupDone} of ${input.setupTotal} steps. ${input.dashboardUrl}`,
  }
}

export function lowCreditsEmail(
  name: string,
  businessNames: string[],
  input: { balance: number; threshold: number; billingUrl: string },
) {
  const businesses = businessNames.join(", ")
  const bodyHtml = [
    emailParagraph(`Hey ${emailStrong(name)},`),
    emailParagraph(
      `Your Atai credit balance is ${emailStrong(input.balance.toLocaleString())}. That is at or below the low-credit mark of ${emailStrong(input.threshold.toLocaleString())}, so work in ${emailStrong(businesses)} will stop when it reaches zero.`,
    ),
    emailButton(input.billingUrl, "Add credits"),
    emailNote(
      "Credits are shared across your businesses. A top-up or a plan change takes effect immediately. Turn this email off in Settings → Notifications.",
    ),
  ].join("")
  return {
    subject: "Your Atai credits are running low",
    html: renderEmailShell({
      title: "Your Atai credits are running low",
      preheader: `Your balance is ${input.balance.toLocaleString()} credits.`,
      eyebrow: "Billing",
      heading: "Your Atai credits are running low",
      bodyHtml,
      footerNote: "You are receiving this because low-credit emails are on for a business you own.",
    }),
    text: `Hey ${name}, your Atai balance is ${input.balance.toLocaleString()} credits, at or below the low-credit mark of ${input.threshold.toLocaleString()}. Add credits: ${input.billingUrl}`,
  }
}

export function agentReportEmail(
  name: string,
  agentName: string,
  businessName: string,
  input: {
    summary: string
    findings: { title: string; detail?: string; severity: string }[]
    actions: { title: string; detail?: string }[]
    reportUrl: string
    dashboardUrl: string
    /** Why the run happened: "its schedule", "an event: a deployment finished" or "a manual run". */
    trigger: string
  },
) {
  const count = input.findings.length
  const highCount = input.findings.filter((finding) => finding.severity === "high").length
  const actionCount = input.actions.length
  const findingLabel = `${count} finding${count === 1 ? "" : "s"}`
  const subjectBusiness = truncate(businessName, 36)
  const subject = count
    ? `${findingLabel}${highCount > 0 ? `, ${highCount} high priority` : ""} from ${agentName} — ${subjectBusiness}`
    : `${agentName} finished a run for ${subjectBusiness}`
  const summaryLine = count
    ? `${emailStrong(agentName)} finished a run for ${emailStrong(businessName)} and found ${emailStrong(findingLabel)} worth your attention.${highCount > 0 ? ` ${emailStrong(`${highCount} ${highCount === 1 ? "is" : "are"} high priority`)}.` : ""}`
    : `${emailStrong(agentName)} finished a run for ${emailStrong(businessName)} and did not find anything that needs attention right now.`

  const severityRank = { high: 0, medium: 1, low: 2 } as const
  const orderedFindings = [...input.findings].sort(
    (a, b) =>
      (severityRank[a.severity as keyof typeof severityRank] ?? 1) -
      (severityRank[b.severity as keyof typeof severityRank] ?? 1),
  )
  const findingRows = orderedFindings.slice(0, 4).map((finding) => {
    const severity = SEVERITY_STYLES[finding.severity as keyof typeof SEVERITY_STYLES] ?? SEVERITY_STYLES.medium
    return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="email-finding" bgcolor="#ffffff" style="margin:0 0 8px 0;background-color:#ffffff;border:1px solid #e4e4e7;border-radius:12px;">
      <tr>
        <td style="padding:14px 16px;">
          <span style="display:inline-block;padding:3px 9px;background-color:${severity.background};border:1px solid ${severity.border};border-radius:999px;font-size:10px;font-weight:700;letter-spacing:0.05em;text-transform:uppercase;color:${severity.text};">${severity.label}</span>
          <div class="email-finding-title" style="margin-top:8px;font-size:14px;line-height:1.5;font-weight:700;color:#18181b;">${escapeHtml(finding.title)}</div>
          ${finding.detail ? `<div class="email-finding-detail" style="margin-top:4px;font-size:13px;line-height:1.6;color:#52525b;">${escapeHtml(truncate(finding.detail, 180))}</div>` : ""}
        </td>
      </tr>
    </table>`
  }).join("")

  const remaining = count - Math.min(count, 4)
  const topAction = input.actions[0]
  const bodyHtml = [
    emailParagraph(`Hey ${emailStrong(name)},`),
    emailParagraph(summaryLine),
    emailStatGrid([
      { label: "Findings", value: String(count) },
      { label: "High priority", value: String(highCount) },
      { label: "Next steps", value: String(actionCount) },
    ]),
    emailSectionLabel("What it found"),
    findingRows || emailNote("No findings this time. The agent will keep watching and email you when something changes."),
    remaining > 0
      ? emailParagraph(`<span class="email-muted" style="color:#52525b;">Plus ${remaining} more finding${remaining === 1 ? "" : "s"} in the full report.</span>`)
      : "",
    topAction
      ? emailNote(`<strong class="email-strong" style="color:#18181b;">Recommended next step:</strong> ${escapeHtml(topAction.title)}${topAction.detail ? `<br /><span class="email-faint" style="font-size:12px;color:#71717a;">${escapeHtml(truncate(topAction.detail, 160))}</span>` : ""}`)
      : "",
    emailParagraph(`<span class="email-faint" style="font-size:12px;color:#71717a;">Ran because of ${escapeHtml(input.trigger)}. Your full report is waiting in Atai.</span>`),
    emailButton(input.reportUrl, count ? `See all ${count} finding${count === 1 ? "" : "s"}` : "Open the report", AGENT_EMAIL_ACCENT),
    emailParagraph(`<a href="${escapeHtml(input.dashboardUrl)}" class="email-link" style="color:${AGENT_EMAIL_ACCENT.text};font-weight:600;">Open your Atai dashboard</a>`),
    emailNote(
      "You are receiving this because email notifications are on for this agent. Turn them off any time in the agent's settings.",
    ),
  ].join("")

  return {
    subject: subject.replace(/[\r\n]+/g, " "),
    html: renderEmailShell({
      title: `${agentName} finished a report`,
      preheader: `${truncate(input.summary, 150)} See the findings and next step.`,
      eyebrow: "Agent report",
      heading: `${agentName} finished a run`,
      bodyHtml,
      accent: AGENT_EMAIL_ACCENT,
      footerNote: "You are receiving this because email notifications are on for this agent.",
    }),
    text: `Hey ${name}, ${agentName} finished a run for ${businessName} because of ${input.trigger}. ${count} finding${count === 1 ? "" : "s"}${highCount > 0 ? `, ${highCount} high priority` : ""}. ${input.summary} Read the full report: ${input.reportUrl} Open Atai: ${input.dashboardUrl}`,
  }
}

/** A background agent could not finish, or stopped itself. The founder gets the
 * reason, whether the charge was refunded, and where to fix it. */
export function agentProblemEmail(
  name: string,
  agentName: string,
  businessName: string,
  input: {
    kind: "failed" | "paused"
    reason: string
    trigger: string
    /** True when the run charge was reversed. */
    refunded?: boolean
    nextStep: string
    actionUrl: string
    actionLabel: string
    dashboardUrl: string
  },
) {
  const heading =
    input.kind === "failed" ? `${agentName} could not finish its run` : `${agentName} paused`
  const subject =
    input.kind === "failed"
      ? `Action needed: ${agentName} could not finish — ${businessName}`
      : `Action needed: ${agentName} paused — ${businessName}`
  const bodyHtml = [
    emailParagraph(`Hey ${emailStrong(name)},`),
    emailParagraph(
      input.kind === "failed"
        ? `${emailStrong(agentName)} tried to run for ${emailStrong(businessName)} because of ${escapeHtml(input.trigger)}, but it could not finish.`
        : `${emailStrong(agentName)} stopped running for ${emailStrong(businessName)}.`,
    ),
    emailNote(`<strong class="email-strong" style="color:#18181b;">What happened:</strong> ${escapeHtml(truncate(input.reason, 400))}`),
    emailNote(
      input.refunded
        ? "The run charge was refunded to your Atai Credits."
        : "No refund is due for this run.",
    ),
    emailParagraph(escapeHtml(input.nextStep)),
    emailButton(input.actionUrl, input.actionLabel, AGENT_EMAIL_ACCENT),
    emailParagraph(`<a href="${escapeHtml(input.dashboardUrl)}" class="email-link" style="color:${AGENT_EMAIL_ACCENT.text};font-weight:600;">Open your Atai dashboard</a>`),
    emailNote(
      "You are receiving this because email notifications are on for this agent. Turn them off any time in the agent's settings.",
    ),
  ].join("")
  return {
    subject: subject.replace(/[\r\n]+/g, " "),
    html: renderEmailShell({
      title: heading,
      preheader: `${truncate(input.reason, 150)} ${input.nextStep}`,
      eyebrow: "Agent needs attention",
      heading,
      bodyHtml,
      accent: AGENT_EMAIL_ACCENT,
      footerNote: "You are receiving this because email notifications are on for this agent.",
    }),
    text: `Hey ${name}, ${heading} for ${businessName} because of ${input.trigger}. ${input.reason} ${input.nextStep} ${input.actionUrl} Open Atai: ${input.dashboardUrl}`,
  }
}

export function connectionFailureEmail(
  name: string,
  businessName: string,
  input: { hostname: string; reason: string; connectionUrl: string },
) {
  const bodyHtml = [
    emailParagraph(`Hey ${emailStrong(name)},`),
    emailParagraph(
      `Atai could not confirm the connection for ${emailStrong(businessName)} at ${emailStrong(input.hostname)}.`,
    ),
    emailNote(escapeHtml(input.reason)),
    emailParagraph("Your ownership claim is not dropped on a single failed check. Re-check from the connection page and restore the tag or file if it was removed."),
    emailButton(input.connectionUrl, "Check the connection"),
    emailNote("Turn connection-failure emails off in Settings → Notifications."),
  ].join("")
  return {
    subject: `Connection needs attention: ${businessName}`,
    html: renderEmailShell({
      title: `Connection needs attention: ${businessName}`,
      preheader: `Atai could not confirm ${input.hostname}.`,
      eyebrow: "Connection",
      heading: `Connection needs attention: ${businessName}`,
      bodyHtml,
      footerNote: "You are receiving this because connection-failure emails are on for this business.",
    }),
    text: `Hey ${name}, Atai could not confirm the connection for ${businessName} at ${input.hostname}. ${input.reason} Check it: ${input.connectionUrl}`,
  }
}

export function businessSecurityEmail(
  name: string,
  businessName: string,
  input: { detail: string; settingsUrl: string },
) {
  const bodyHtml = [
    emailParagraph(`Hey ${emailStrong(name)},`),
    emailParagraph(`A security or access change was made to ${emailStrong(businessName)}.`),
    emailNote(escapeHtml(input.detail)),
    emailButton(input.settingsUrl, "Review the business"),
    emailNote(
      "If you did not expect this, review the people and domains on the business, then contact support at hi@atai.ink. Turn security emails off in Settings → Notifications.",
    ),
  ].join("")
  return {
    subject: `Access changed for ${businessName}`,
    html: renderEmailShell({
      title: `Access changed for ${businessName}`,
      preheader: input.detail,
      eyebrow: "Security",
      heading: `Access changed for ${businessName}`,
      bodyHtml,
      footerNote: "You are receiving this because security emails are on for this business.",
    }),
    text: `Hey ${name}, ${input.detail} Review ${businessName}: ${input.settingsUrl}`,
  }
}
