"use client"

import { useEffect, useState } from "react"
import { Loader2 } from "lucide-react"
import { toast } from "sonner"

import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { postJson, useSession } from "@/lib/client/api"

export interface DeletableBusiness {
  id: string
  name: string
}

/**
 * The only permanent-delete confirmation for a connected business. It asks for
 * the account email (and password for a password account) because deletion
 * cascades further than any other action in the workspace.
 */
export function DeleteConnectedBusinessDialog({
  business,
  open,
  onOpenChange,
  onDeleted,
}: {
  business: DeletableBusiness | null
  open: boolean
  onOpenChange: (value: boolean) => void
  onDeleted: () => void
}) {
  const { session } = useSession()
  const isPasswordUser = session?.user?.authProvider === "password"
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [deleting, setDeleting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (open) return
    setEmail("")
    setPassword("")
    setError(null)
    setDeleting(false)
  }, [open])

  if (!business) return null

  const emailMatches = email.trim().toLowerCase() === (session?.user?.email ?? "").toLowerCase()
  const canDelete = !deleting && emailMatches && (!isPasswordUser || password.length > 0)

  async function handleDelete() {
    if (!business) return
    setDeleting(true)
    setError(null)
    try {
      await postJson(`/api/businesses/${business.id}/delete`, {
        confirmEmail: email.trim(),
        ...(isPasswordUser ? { currentPassword: password } : {}),
      })
      toast.success("Business deleted")
      onOpenChange(false)
      onDeleted()
    } catch (cause) {
      setError((cause as Error).message || "Failed to delete business")
      setDeleting(false)
    }
  }

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent className="max-h-[min(90vh,44rem)] overflow-y-auto">
        <AlertDialogHeader>
          <AlertDialogTitle>Permanently delete {business.name}?</AlertDialogTitle>
          <AlertDialogDescription className="block space-y-2">
            <span className="block">
              This permanently removes the connected business, its applications, its people and its workspace
              records. Atai also releases its ownership claim on the website, so another Atai account can connect
              it. Runtime keys are revoked.
            </span>
            <span className="block">
              Anything running outside Atai — hosting, DNS, your domain registrar, third-party subscriptions — is
              not cancelled or removed. Billing, refund and audit records are retained. This cannot be undone.
            </span>
          </AlertDialogDescription>
        </AlertDialogHeader>

        <div className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="delete-business-email" className="text-sm font-medium">
              Confirm with your account email
            </Label>
            <Input
              id="delete-business-email"
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder={session?.user?.email ?? "you@example.com"}
              autoComplete="email"
              disabled={deleting}
            />
          </div>

          {isPasswordUser ? (
            <div className="space-y-2">
              <Label htmlFor="delete-business-password" className="text-sm font-medium">
                Confirm with your current password
              </Label>
              <Input
                id="delete-business-password"
                type="password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="Enter current password"
                autoComplete="current-password"
                disabled={deleting}
              />
            </div>
          ) : (
            <p className="text-xs leading-5 text-muted-foreground">
              Your account signs in with {session?.user?.authProvider === "github" ? "GitHub" : "Google"}, so typing
              your account email is the confirmation.
            </p>
          )}

          {error ? (
            <p className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
              {error}
            </p>
          ) : null}
        </div>

        <AlertDialogFooter>
          <AlertDialogCancel disabled={deleting}>Cancel</AlertDialogCancel>
          <Button variant="destructive" onClick={() => void handleDelete()} disabled={!canDelete}>
            {deleting ? <Loader2 className="size-3.5 animate-spin" /> : "Delete permanently"}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
