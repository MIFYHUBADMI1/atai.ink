import {
  LockedFeaturePage,
  featureNameFromTitle,
  hasFeatureCopy,
  type LockedFeatureProps,
} from "./locked-feature"

/**
 * A plan gate for a page whose feature the current plan does not include.
 *
 * The page must not render its real design or data for a founder who cannot use
 * it — that leaks the layout and ships the rows to the browser. This delegates
 * to the concealment cover, which shows a sealed, abstract preview and the plan
 * ladder instead. The API refuses the work as well; this is the honest UI.
 *
 * Kept as the compatibility entry point so every existing page adopts the cover
 * without a rewrite.
 */
export function PlanFeatureGate({
  title,
  description,
  requiredPlan = "Premium Starter",
  className,
  feature,
  unlocks,
  plans,
  currentPlan,
  icon,
  primaryHref,
  primaryLabel,
  secondaryHref,
  secondaryLabel,
  note,
}: {
  title: string
  description: string
  requiredPlan?: string
  className?: string
  feature?: string
} & Partial<
  Pick<
    LockedFeatureProps,
    | "unlocks"
    | "plans"
    | "currentPlan"
    | "icon"
    | "primaryHref"
    | "primaryLabel"
    | "secondaryHref"
    | "secondaryLabel"
    | "note"
  >
>) {
  const resolvedFeature = feature ?? featureNameFromTitle(title)
  const mapped = hasFeatureCopy(resolvedFeature)

  return (
    <LockedFeaturePage
      feature={resolvedFeature}
      requiredPlan={requiredPlan}
      className={className}
      // A mapped capability gets the selling copy; an unmapped one keeps the
      // page's own words rather than a generic headline.
      title={mapped ? undefined : title}
      description={mapped ? undefined : description}
      reason={mapped ? description : undefined}
      unlocks={unlocks}
      plans={plans}
      currentPlan={currentPlan}
      icon={icon}
      primaryHref={primaryHref}
      primaryLabel={primaryLabel}
      secondaryHref={secondaryHref}
      secondaryLabel={secondaryLabel}
      note={note}
    />
  )
}
