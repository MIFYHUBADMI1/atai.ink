/** Client-side form checks for the change-email dialog. The server repeats
 * every one; this exists so the dialog can explain the problem before a
 * request and never sends a password account's form without its password. */
export function changeEmailFormError(input: {
  newEmail: string
  currentEmail: string
  needsPassword: boolean
  currentPassword: string
}): string | null {
  const newEmail = input.newEmail.trim()
  if (!newEmail) return "Enter the new email address."
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(newEmail)) return "Enter a valid email address."
  if (input.currentEmail && newEmail.toLowerCase() === input.currentEmail.trim().toLowerCase()) {
    return "This is already your current email address."
  }
  if (input.needsPassword && !input.currentPassword) {
    return "Enter your current password to change your email address."
  }
  return null
}
