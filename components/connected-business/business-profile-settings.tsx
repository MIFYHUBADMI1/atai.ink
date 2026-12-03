"use client"

import { useEffect, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import { Building2, Loader2, Trash2, Upload } from "lucide-react"
import { toast } from "sonner"

import { BusinessLogo } from "@/components/connected-business/business-logo"
import { SectionCard } from "@/components/connected-business/page-ui"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { patchJson } from "@/lib/client/api"
import { useClientStore } from "@/lib/store/client-store"
import { cn } from "@/lib/utils"
import type { BusinessDoc } from "@/lib/types/business"

const LOGO_TYPES = ["image/png", "image/jpeg", "image/webp", "image/gif"]
const LOGO_MAX_BYTES = 5 * 1024 * 1024
const DESCRIPTION_MAX = 280
const INDUSTRY_MAX = 60

type ProfileBusiness = Pick<BusinessDoc, "id" | "name" | "status" | "logoUrl" | "description" | "industry">

/**
 * The founder's identity controls: mark, name, description and industry.
 *
 * The write is one PATCH so a founder never saves a half-profile. The logo is
 * a separate upload because the provider returns the URL, not the form.
 */
export function BusinessProfileSettings({
  business,
  canManage,
}: {
  business: ProfileBusiness
  canManage: boolean
}) {
  const router = useRouter()
  const fileInput = useRef<HTMLInputElement>(null)
  const [name, setName] = useState(business.name)
  const [description, setDescription] = useState(business.description ?? "")
  const [industry, setIndustry] = useState(business.industry ?? "")
  const [logoUrl, setLogoUrl] = useState<string | null>(business.logoUrl ?? null)
  const [saving, setSaving] = useState(false)
  const [logoBusy, setLogoBusy] = useState(false)
  const [dragging, setDragging] = useState(false)

  useEffect(() => {
    setName(business.name)
    setDescription(business.description ?? "")
    setIndustry(business.industry ?? "")
    setLogoUrl(business.logoUrl ?? null)
  }, [business.name, business.description, business.industry, business.logoUrl])

  const archived = business.status === "archived"
  const readOnly = !canManage || archived
  const dirty =
    name.trim() !== business.name ||
    description.trim() !== (business.description ?? "") ||
    industry.trim() !== (business.industry ?? "")

  async function saveProfile() {
    if (readOnly || saving) return
    setSaving(true)
    try {
      await patchJson(`/api/businesses/${business.id}`, {
        name: name.trim(),
        description: description.trim(),
        industry: industry.trim(),
      })
      toast.success("Business profile saved")
      void useClientStore.getState().refreshBusiness()
      router.refresh()
    } catch (error) {
      toast.error((error as Error).message || "Could not save the business profile")
    } finally {
      setSaving(false)
    }
  }

  async function uploadLogo(file: File) {
    if (readOnly || logoBusy) return
    if (!LOGO_TYPES.includes(file.type)) {
      toast.error("Choose a PNG, JPEG, WEBP or GIF image.")
      return
    }
    if (file.size > LOGO_MAX_BYTES) {
      toast.error("Keep the logo under 5 MB.")
      return
    }
    setLogoBusy(true)
    try {
      const form = new FormData()
      form.append("file", file)
      const response = await fetch(`/api/businesses/${business.id}/logo`, { method: "POST", body: form })
      const payload = (await response.json().catch(() => null)) as
        | { ok?: boolean; data?: { logoUrl?: string }; error?: { message?: string } }
        | null
      if (!response.ok || !payload?.data?.logoUrl) {
        throw new Error(payload?.error?.message || "Could not upload the logo")
      }
      setLogoUrl(payload.data.logoUrl)
      toast.success("Logo updated")
      void useClientStore.getState().refreshBusiness()
      router.refresh()
    } catch (error) {
      toast.error((error as Error).message || "Could not upload the logo")
    } finally {
      setLogoBusy(false)
      if (fileInput.current) fileInput.current.value = ""
    }
  }

  async function removeLogo() {
    if (readOnly || logoBusy) return
    setLogoBusy(true)
    try {
      const response = await fetch(`/api/businesses/${business.id}/logo`, { method: "DELETE" })
      const payload = (await response.json().catch(() => null)) as
        | { ok?: boolean; error?: { message?: string } }
        | null
      if (!response.ok) throw new Error(payload?.error?.message || "Could not remove the logo")
      setLogoUrl(null)
      toast.success("Logo removed")
      void useClientStore.getState().refreshBusiness()
      router.refresh()
    } catch (error) {
      toast.error((error as Error).message || "Could not remove the logo")
    } finally {
      setLogoBusy(false)
    }
  }

  function onDrop(event: React.DragEvent<HTMLDivElement>) {
    event.preventDefault()
    setDragging(false)
    const file = event.dataTransfer.files?.[0]
    if (file) void uploadLogo(file)
  }

  return (
    <SectionCard
      icon={Building2}
      title="Business profile"
      description="The name, mark and description the co-founder uses when it talks about this business."
    >
      <div className="flex flex-col gap-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div
            onDragOver={(event) => {
              if (readOnly) return
              event.preventDefault()
              setDragging(true)
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={onDrop}
            className={cn(
              "flex min-w-0 items-center gap-3 rounded-2xl border border-dashed p-3 transition-colors",
              dragging ? "border-primary bg-primary/5" : "border-border bg-muted/20",
            )}
          >
            <BusinessLogo
              name={name || business.name}
              logoUrl={logoUrl}
              className="size-16 rounded-2xl text-xl ring-1 ring-border"
            />
            <div className="min-w-0">
              <p className="text-sm font-medium">Business logo</p>
              <p className="mt-0.5 text-xs leading-5 text-muted-foreground">
                PNG, JPEG, WEBP or GIF, up to 5 MB. Drag a file here or choose one.
              </p>
              {!readOnly ? (
                <div className="mt-2 flex flex-wrap gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={logoBusy}
                    onClick={() => fileInput.current?.click()}
                  >
                    {logoBusy ? <Loader2 className="size-3.5 animate-spin" /> : <Upload className="size-3.5" />}
                    {logoUrl ? "Change logo" : "Upload logo"}
                  </Button>
                  {logoUrl ? (
                    <Button type="button" variant="ghost" size="sm" disabled={logoBusy} onClick={() => void removeLogo()}>
                      <Trash2 className="size-3.5" />
                      Remove
                    </Button>
                  ) : null}
                </div>
              ) : null}
              <input
                ref={fileInput}
                type="file"
                accept={LOGO_TYPES.join(",")}
                className="sr-only"
                onChange={(event) => {
                  const file = event.target.files?.[0]
                  if (file) void uploadLogo(file)
                }}
              />
            </div>
          </div>
        </div>

        {readOnly ? (
          <p className="rounded-xl border border-border bg-muted/30 px-3 py-2 text-xs leading-5 text-muted-foreground">
            {archived
              ? "Restore this business before changing its profile."
              : "Only an owner or admin can change these settings."}
          </p>
        ) : null}

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-2 sm:col-span-2">
            <Label htmlFor="business-name">Name</Label>
            <Input
              id="business-name"
              value={name}
              maxLength={120}
              disabled={readOnly || saving}
              onChange={(event) => setName(event.target.value)}
            />
          </div>
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <Label htmlFor="business-industry">Industry</Label>
              <span className="text-[11px] tabular-nums text-muted-foreground">
                {industry.length}/{INDUSTRY_MAX}
              </span>
            </div>
            <Input
              id="business-industry"
              value={industry}
              maxLength={INDUSTRY_MAX}
              placeholder="e.g. Home services"
              disabled={readOnly || saving}
              onChange={(event) => setIndustry(event.target.value)}
            />
          </div>
          <div className="flex flex-col gap-2 sm:col-span-2">
            <div className="flex items-center justify-between gap-2">
              <Label htmlFor="business-description">Description</Label>
              <span className="text-[11px] tabular-nums text-muted-foreground">
                {description.length}/{DESCRIPTION_MAX}
              </span>
            </div>
            <Textarea
              id="business-description"
              value={description}
              maxLength={DESCRIPTION_MAX}
              rows={3}
              placeholder="What the business does, in one or two sentences."
              disabled={readOnly || saving}
              onChange={(event) => setDescription(event.target.value)}
            />
          </div>
        </div>

        {!readOnly ? (
          <div className="flex flex-wrap items-center justify-end gap-2">
            <Button type="button" disabled={!dirty || saving} onClick={() => void saveProfile()}>
              {saving ? <Loader2 className="size-4 animate-spin" /> : null}
              Save profile
            </Button>
          </div>
        ) : null}
      </div>
    </SectionCard>
  )
}
