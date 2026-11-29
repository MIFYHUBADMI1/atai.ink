"use client"

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog"
import { ChangeEmailDialogView, type ChangeEmailDialogViewProps } from "./change-email-dialog-view"

export interface ChangeEmailDialogProps extends Omit<ChangeEmailDialogViewProps, "onCancel"> {
  open: boolean
  onOpenChange: (open: boolean) => void
}

export function ChangeEmailDialog({ open, onOpenChange, ...view }: ChangeEmailDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="overflow-hidden p-0 sm:max-w-lg">
        <DialogTitle className="sr-only">Change your email address</DialogTitle>
        <DialogDescription className="sr-only">
          Enter the new address and, for a password account, your current password.
        </DialogDescription>
        <ChangeEmailDialogView {...view} onCancel={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  )
}
