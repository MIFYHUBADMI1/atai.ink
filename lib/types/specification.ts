import { z } from "zod"
import type { AIArtifact } from "./ai-artifacts"

/**
 * ApplicationSpecification
 * ------------------------
 * Describes what the analyzed website (or scratch idea) is expected to become
 * as a working full-stack application. This is an AI-generated interpretation
 * that the user can review and edit before a build is launched (spec 6, 14, 15).
 */

/** Null-tolerant optional text: legacy AI generations sometimes stored null
 * instead of omitting the field. Accepting and normalizing null → undefined
 * here keeps every full-spec reparse (section updates, builds) working for
 * old documents instead of 422-ing all plan edits. */
const optionalText = z.string().nullish().transform((v) => v ?? undefined)

export const SuggestedFeatureSchema = z.object({
  key: z.string(),
  label: z.string(),
  description: optionalText,
  enabled: z.boolean().default(false),
})
export type SuggestedFeature = z.infer<typeof SuggestedFeatureSchema>

export const SpecDataEntitySchema = z.object({
  name: z.string(),
  description: optionalText,
  fields: z.array(z.string()).default([]),
})
export type SpecDataEntity = z.infer<typeof SpecDataEntitySchema>

export const CoreFlowSchema = z.object({
  name: z.string(),
  description: optionalText,
})
export type CoreFlow = z.infer<typeof CoreFlowSchema>

export const ApplicationSpecificationSchema = z.object({
  applicationType: z.string(),
  title: z.string(),
  description: z.string(),
  /** Short statement of what the app does.
   * @deprecated Read through readCombinedFoundation; new drafts store the
   * whole foundation in `vision`. Still required so older plans validate. */
  purpose: z.string(),
  // ── Business-plan layer (Collaborate workspace, atai-pivot spec) ──
  // All optional with defaults so pre-existing specs validate unchanged.
  /** Combined foundation — vision, purpose, problem and solution in one
   * document. The purpose/problem/solution fields are legacy copies. */
  vision: z.string().optional(),
  /** @deprecated Legacy section. See purpose. */
  problem: z.string().optional(),
  /** @deprecated Legacy section. See purpose. */
  solution: z.string().optional(),
  /** @deprecated Legacy field from when the value proposition was a separate
   * section. Still stored so older plans validate; read through
   * readCombinedMarketingPlan (or readValuePropositionText). */
  valueProposition: z.string().optional(),
  businessModel: z.string().optional(),
  revenueModel: z.string().optional(),
  /** Product-facing plans, prices, limits, and upgrade paths — carried into the build. */
  pricingTiers: z.string().optional(),
  /** Comprehensive pricing structure with detailed tier breakdown */
  pricingStructure: z.string().optional(),
  /** Brand colors, logo guidance, and visual personality.
   * @deprecated Legacy field from when brand identity was a separate section.
   * Still stored so older plans validate; read through readCombinedDesignDirection. */
  brandIdentity: z.string().optional(),
  /** Theme selection, dark mode strategy, and UI style preferences.
   * @deprecated Legacy field from when theme & appearance was a separate section.
   * See brandIdentity. */
  themePreferences: z.string().optional(),
  /** Visual system: theme, color tokens, density, light/dark — carried into the build.
   * @deprecated Legacy field from when the visual system was a separate section.
   * See brandIdentity. */
  appearance: z.string().optional(),
  /** Heading, body, and mono fonts the generated app must use.
   * @deprecated Legacy field from when typography was a separate section.
   * See brandIdentity. */
  typography: z.string().optional(),
  /** Atai Runtime capabilities the generated app will consume (@atai-group/sdk) —
   * planned in the Collaborate workspace, honored by the build prompt. */
  runtimeIntegrations: z.string().optional(),
  /** The owner's console: which admin surfaces the app ships, what each one
   * manages, who can reach them, and how the first administrator signs in.
   * Drafted in the Collaborate workspace and carried into the build prompt. */
  adminConsole: z.string().optional(),
  /** SEO & search-engine plan for the generated application — drafted in the
   * Collaborate workspace, carried verbatim into the build prompt. Covers
   * metadata, sitemap/robots, structured data, and site-verification tags. */
  seoPlan: z.string().optional(),
  /** @deprecated Legacy field from when market positioning was a separate
   * section. Still stored so older plans validate; read through
   * readCombinedMarketingPlan (or readMarketPositioningText). */
  marketPositioning: z.string().optional(),
  /** Combined go-to-market document — value proposition, market positioning,
   * marketing, launch and growth in one document. */
  marketingPlan: z.string().optional(),
  /** @deprecated Legacy fields from when launch/growth were separate sections.
   * Still stored so older plans validate; read through readCombinedMarketingPlan. */
  launchPlan: z.string().optional(),
  /** @deprecated See launchPlan. */
  growthPlan: z.string().optional(),
  targetUsers: z.array(z.string()).default([]),
  userRoles: z.array(z.string()).default([]),
  coreFlows: z.array(CoreFlowSchema).default([]),
  suggestedFeatures: z.array(SuggestedFeatureSchema).default([]),
  dataEntities: z.array(SpecDataEntitySchema).default([]),
  authenticationRequirements: z.string().optional(),
  backendRequirements: z.array(z.string()).default([]),
  integrations: z.array(z.string()).default([]),
  /** Combined design direction — brand identity, visual system, typography,
   * theme and responsive behaviour in one document. */
  designDirection: z.string().optional(),
  /** @deprecated Legacy field from when responsive behaviour was a separate
   * section. Still stored so older plans validate; read through
   * readCombinedDesignDirection. */
  responsiveRequirements: z.string().optional(),
  additionalInstructions: z.string().default(""),
  complexity: z.enum(["simple", "medium", "complex"]).optional(),
  /** Which pipeline drafted this plan: the deep staged pipeline, a chosen
   * quick draft, or a quick draft used after the deep pipeline failed.
   * Older plans may not have it yet. */
  planPipeline: z.enum(["enhanced", "legacy", "legacy-fallback"]).optional(),
})
export type ApplicationSpecification = z.infer<typeof ApplicationSpecificationSchema>

/** A valid specification with no content, used when no field can be recovered. */
export function emptyApplicationSpecification(): ApplicationSpecification {
  return {
    applicationType: "web_app",
    title: "",
    description: "",
    purpose: "",
    targetUsers: [],
    userRoles: [],
    coreFlows: [],
    suggestedFeatures: [],
    dataEntities: [],
    backendRequirements: [],
    integrations: [],
    additionalInstructions: "",
  }
}

function hasSpecificationContent(spec: ApplicationSpecification): boolean {
  return Boolean(
    spec.title.trim() ||
      spec.description.trim() ||
      spec.purpose.trim() ||
      spec.coreFlows.length ||
      spec.suggestedFeatures.length ||
      spec.dataEntities.length ||
      spec.targetUsers.length ||
      spec.userRoles.length,
  )
}

/**
 * The parsed plan an older run captured but never wrote to the project row.
 * Prefer the final plan, then the planner's own specification, newest first.
 */
export function specificationFromArtifacts(
  artifacts: readonly AIArtifact[] | undefined,
): ApplicationSpecification | undefined {
  if (!artifacts?.length) return undefined
  const ordered = [...artifacts].sort((a, b) => b.at - a.at)
  for (const kind of ["final_spec", "specification"] as const) {
    for (const artifact of ordered) {
      if (artifact.kind !== kind || !artifact.content || typeof artifact.content !== "object") continue
      const { specification } = coerceApplicationSpecification(artifact.content)
      if (hasSpecificationContent(specification)) return specification
    }
  }
  return undefined
}

export interface SpecificationRecovery {
  specification: ApplicationSpecification
  /** Fields the model sent in a shape the plan could not use. */
  droppedFields: string[]
  /** True when the reply was not a clean, fully valid specification. */
  recovered: boolean
}

/**
 * Keep every usable plan field from a reply that is not fully valid.
 *
 * A model that runs out of tokens or writes a raw newline inside one long
 * section should not cost the founder the whole plan. The required identity
 * fields get safe empty defaults, each optional field is validated on its own,
 * and the collaboration editor lets the founder fill the rest.
 */
export function coerceApplicationSpecification(input: unknown): SpecificationRecovery {
  const direct = ApplicationSpecificationSchema.safeParse(input)
  if (direct.success) {
    return { specification: direct.data, droppedFields: [], recovered: false }
  }

  const record =
    input && typeof input === "object" && !Array.isArray(input)
      ? (input as Record<string, unknown>)
      : {}
  const base: Record<string, unknown> = {
    applicationType: "web_app",
    title: "",
    description: "",
    purpose: "",
  }
  const droppedFields: string[] = []

  for (const [key, field] of Object.entries(ApplicationSpecificationSchema.shape)) {
    if (!(key in record)) continue
    const parsed = field.safeParse(record[key])
    if (parsed.success) base[key] = parsed.data
    else droppedFields.push(key)
  }

  try {
    return {
      specification: ApplicationSpecificationSchema.parse(base),
      droppedFields,
      recovered: true,
    }
  } catch {
    return {
      specification: emptyApplicationSpecification(),
      droppedFields,
      recovered: true,
    }
  }
}

/** Business-plan fields displayed as plan sections in the Collaborate
 * workspace. Optional — older projects may not have them yet. */
export const BUSINESS_PLAN_FIELDS = [
  "vision",
  "businessModel",
  "revenueModel",
  "pricingTiers",
  "runtimeIntegrations",
  "adminConsole",
  "seoPlan",
  "marketingPlan",
] as const
export type BusinessPlanField = (typeof BUSINESS_PLAN_FIELDS)[number]

/** Default feature catalog shown as checkboxes in the plan editor. */
export const DEFAULT_FEATURES: SuggestedFeature[] = [
  { key: "auth", label: "Authentication", description: "User sign up, login, sessions", enabled: true },
  { key: "database", label: "Database", description: "Persistent data storage", enabled: true },
  { key: "dashboard", label: "Dashboard", description: "Primary user dashboard", enabled: true },
  { key: "api", label: "API", description: "Backend API endpoints", enabled: true },
  { key: "payments", label: "Payments", description: "Checkout and billing", enabled: false },
  { key: "admin", label: "Admin panel", description: "Administrative management UI", enabled: false },
  { key: "uploads", label: "File uploads", description: "Upload and manage files", enabled: false },
]
