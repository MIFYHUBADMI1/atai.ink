import {
  emailButton,
  emailCodeBlock,
  emailMetaTable,
  emailNote,
  emailParagraph,
  emailStrong,
  renderEmailShell,
  escapeHtml,
} from "@/lib/email/layout"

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
    findings: { title: string; severity: string }[]
    actions: { title: string }[]
    reportUrl: string
    /** Why the run happened: "its schedule" or "an event: a deployment finished". */
    trigger: string
  },
) {
  const rows = [
    { label: "Agent", value: agentName },
    { label: "Business", value: businessName },
    { label: "Ran because of", value: input.trigger },
    ...input.findings.slice(0, 3).map((finding) => ({
      label: `${finding.severity === "high" ? "High" : finding.severity === "low" ? "Low" : "Medium"} finding`,
      value: finding.title,
    })),
    ...(input.actions[0] ? [{ label: "Next step", value: input.actions[0].title }] : []),
  ]
  const bodyHtml = [
    emailParagraph(`Hey ${emailStrong(name)},`),
    emailParagraph(
      `${emailStrong(agentName)} finished a report for ${emailStrong(businessName)} because of ${escapeHtml(input.trigger)}.`,
    ),
    emailParagraph(escapeHtml(input.summary)),
    emailMetaTable(rows),
    emailButton(input.reportUrl, "Read the full report"),
    emailNote(
      "You are receiving this because a background report landed and email is on for this agent. Turn it off in the agent's settings.",
    ),
  ].join("")
  return {
    subject: `${agentName.replace(/[\r\n]+/g, " ")} finished a report for ${businessName.replace(/[\r\n]+/g, " ")}`,
    html: renderEmailShell({
      title: `${agentName} finished a report`,
      preheader: input.summary.slice(0, 160),
      eyebrow: "Agent report",
      heading: `${agentName} finished a report`,
      bodyHtml,
      footerNote: "You are receiving this because a background agent report landed.",
    }),
    text: `Hey ${name}, ${agentName} finished a report for ${businessName} because of ${input.trigger}: ${input.summary} Read it: ${input.reportUrl}`,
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
  },
) {
  const heading =
    input.kind === "failed" ? `${agentName} could not finish its run` : `${agentName} paused`
  const rows = [
    { label: "Agent", value: agentName },
    { label: "Business", value: businessName },
    { label: "Ran because of", value: input.trigger },
    ...(input.refunded ? [{ label: "Charge", value: "Refunded to your Atai Credits" }] : []),
  ]
  const bodyHtml = [
    emailParagraph(`Hey ${emailStrong(name)},`),
    emailParagraph(
      input.kind === "failed"
        ? `${emailStrong(agentName)} tried to run for ${emailStrong(businessName)} because of ${escapeHtml(input.trigger)}, but it could not finish.`
        : `${emailStrong(agentName)} stopped running for ${emailStrong(businessName)}.`,
    ),
    emailNote(escapeHtml(input.reason)),
    emailMetaTable(rows),
    emailParagraph(escapeHtml(input.nextStep)),
    emailButton(input.actionUrl, input.actionLabel),
    emailNote(
      "You are receiving this because email is on for this agent. Turn it off in the agent's settings.",
    ),
  ].join("")
  return {
    subject: `${agentName.replace(/[\r\n]+/g, " ")} ${input.kind === "failed" ? "could not finish a run" : "paused"} — ${businessName.replace(/[\r\n]+/g, " ")}`,
    html: renderEmailShell({
      title: heading,
      preheader: input.reason.slice(0, 160),
      eyebrow: "Agent needs attention",
      heading,
      bodyHtml,
      footerNote: "You are receiving this because email is on for this agent.",
    }),
    text: `Hey ${name}, ${heading} for ${businessName} because of ${input.trigger}. ${input.reason} ${input.nextStep} ${input.actionUrl}`,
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
