import { ProjectThumbnail } from "@/components/project-thumbnail"
import { cn } from "@/lib/utils"

/**
 * One mark for a business: the uploaded logo when there is one, otherwise the
 * founder's initial on the product tile. Used in the rail, the page hero, the
 * portfolio and Settings so the business looks the same everywhere.
 */
export function BusinessLogo({
  name,
  logoUrl,
  className,
}: {
  name: string
  logoUrl?: string | null
  className?: string
}) {
  const initial = name.trim().charAt(0).toUpperCase() || "B"
  return (
    <ProjectThumbnail
      src={logoUrl}
      alt={`${name} logo`}
      className={cn("shrink-0 object-contain", className)}
      fallback={
        <span
          className={cn(
            "grid shrink-0 place-items-center bg-primary/10 text-sm font-semibold uppercase text-primary",
            className,
          )}
          aria-hidden
        >
          {initial}
        </span>
      }
    />
  )
}
