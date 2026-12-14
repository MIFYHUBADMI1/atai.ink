import type { LucideIcon } from "lucide-react"
import {
  Activity,
  AlertTriangle,
  BarChart3,
  BookOpen,
  Boxes,
  Bug,
  Bot,
  Coins,
  CreditCard,
  Database,
  FileText,
  Gauge,
  Gift,
  Globe,
  GraduationCap,
  Scale,
  LayoutDashboard,
  Lightbulb,
  Megaphone,
  MessageSquare,
  MonitorSmartphone,
  Newspaper,
  Package,
  PlayCircle,
  Receipt,
  Route,
  Settings,
  ShoppingCart,
  UserPlus,
  Users,
  Wallet,
  Webhook,
  Workflow,
  X,
} from "lucide-react"

export type AdminNavItem = {
  href: string
  label: string
  icon: LucideIcon
  description: string
}

export type AdminNavGroup = {
  id: string
  label: string
  items: AdminNavItem[]
}

export const ADMIN_NAV: AdminNavGroup[] = [
  {
    id: "overview",
    label: "Overview",
    items: [
      { href: "/admin", label: "Command center", icon: LayoutDashboard, description: "Every admin page, live demand, and shortcuts." },
      { href: "/admin/tools", label: "Admin tools", icon: Coins, description: "Self-credit and operator utilities." },
    ],
  },
  {
    id: "operate",
    label: "Operate",
    items: [
      { href: "/admin/runtime", label: "Runtime", icon: Route, description: "Usage, financials, and founder control." },
      { href: "/admin/runtime/pricing", label: "Runtime pricing", icon: BarChart3, description: "Runtime plan and usage pricing." },
      { href: "/admin/infrastructure", label: "Infrastructure", icon: Database, description: "Storage, plans, sync, and cost." },
      { href: "/admin/session-policy", label: "Session policy", icon: MonitorSmartphone, description: "Active-session caps for users and admins." },
      { href: "/admin/domains/claims", label: "Business claims", icon: Globe, description: "Who holds each connected business, and the audited support release." },
      { href: "/admin/connected-business", label: "Business rollout", icon: Users, description: "Who sees the connected-business workspace, and the internal test cohort." },
      { href: "/admin/demo", label: "Demo accounts", icon: PlayCircle, description: "Seed the read-only public demo and the private walkthrough account." },
      { href: "/admin/planning-runs", label: "Planning runs", icon: Workflow, description: "Build-planning pipeline observability." },
      { href: "/admin/agents", label: "Autonomous agents", icon: Bot, description: "Fleet health, execution throughput, credit consumption and tenant investigation." },
      { href: "/admin/cron", label: "Scheduled jobs", icon: Activity, description: "Cron runs, returned values, failures, and the first place to look." },
      { href: "/admin/ads", label: "Advertising", icon: Megaphone, description: "Promotion requests, quotations, and manual execution." },
      { href: "/admin/ads/packages", label: "Ad packages", icon: Package, description: "Promotional package prices, durations, and reach estimates." },
      { href: "/admin/growth-packages", label: "Growth packages", icon: Package, description: "SEO & Visibility package price, post credits, expert-post queue." },
    ],
  },
  {
    id: "people",
    label: "People",
    items: [
      { href: "/admin/users", label: "Users", icon: Users, description: "Accounts, credits, suspend, and access." },
      { href: "/admin/referrals", label: "Referrals", icon: UserPlus, description: "Referral rewards and fraud flags." },
      { href: "/admin/cancellations", label: "Cancellations", icon: X, description: "Subscription cancellation requests." },
    ],
  },
  {
    id: "money",
    label: "Money",
    items: [
      { href: "/admin/billing", label: "Billing", icon: Receipt, description: "Revenue, credits, and billing overview." },
      { href: "/admin/billing/catalog", label: "Catalog", icon: Boxes, description: "Versioned commercial products, prices, credits, and Dodo mappings." },
      { href: "/admin/billing/configuration", label: "Pricing & credits", icon: Settings, description: "Every runtime credit cost, reward, and billing setting." },
      { href: "/admin/billing/offers", label: "Offers & campaigns", icon: Gift, description: "Bonus-credit offers on plans and credit packs." },
      { href: "/admin/billing/plans", label: "Plans", icon: Package, description: "Catalog subscription plans and prices; edit in Catalog authoring." },
      { href: "/admin/billing/credit-packs", label: "Credit packs", icon: Wallet, description: "Catalog credit packs and prices; edit in Catalog authoring." },
      { href: "/admin/billing/subscriptions", label: "Subscriptions", icon: CreditCard, description: "Live subscriptions." },
      { href: "/admin/billing/user-billing", label: "User billing", icon: Users, description: "Per-user billing state." },
      { href: "/admin/billing/webhooks", label: "Webhooks", icon: Webhook, description: "Payment webhook log." },
      { href: "/admin/billing/audit", label: "Billing audit", icon: FileText, description: "Billing audit trail." },
      { href: "/admin/billing/reconciliation", label: "Reconciliation", icon: Scale, description: "Payments vs credits vs entitlements." },
      { href: "/admin/payments", label: "Legacy top-ups", icon: ShoppingCart, description: "Historical Mobile Money records (read-only)." },
      { href: "/admin/transactions", label: "Transactions", icon: CreditCard, description: "Credit activity across users." },
      { href: "/admin/ledger", label: "Ledger", icon: FileText, description: "Detailed credit ledger." },
      { href: "/admin/dodo-products", label: "Dodo products", icon: Package, description: "Provision Dodo products; map ids in Catalog." },
    ],
  },
  {
    id: "product",
    label: "Product",
    items: [
      { href: "/admin/blog", label: "Content Studio", icon: Newspaper, description: "Write, audit, publish and measure blog articles." },
      { href: "/admin/resources", label: "Resources", icon: BookOpen, description: "Publish guides, tutorials, roadmaps, PDFs, images, and videos." },
      { href: "/admin/lessons", label: "Business lessons", icon: GraduationCap, description: "Stage-tagged lessons merged into the founder libraries." },
      { href: "/admin/learning", label: "Learning structure", icon: Route, description: "Learning paths and the topic categories founders filter by." },
      { href: "/admin/cofounder-models", label: "Co-founder engines", icon: Bot, description: "AI co-founder modes, models, and credit costs." },
      { href: "/admin/feature-requests", label: "Feature requests", icon: Lightbulb, description: "Demand, review, and status." },
      { href: "/admin/bug-reports", label: "Bug reports", icon: Bug, description: "Feedback hub reports, incidents, and rewards." },
      { href: "/admin/bug-reports/incidents", label: "Incidents", icon: AlertTriangle, description: "Recurring production issue grouping." },
      { href: "/admin/bug-reports/settings", label: "Feedback settings", icon: Settings, description: "Launcher, reporting, and reward configuration." },
      { href: "/admin/feedback", label: "Doc feedback", icon: MessageSquare, description: "Documentation thumbs and comments." },
    ],
  },
]

export const ADMIN_LEAVE: AdminNavItem[] = [
  { href: "/dashboard", label: "Founder home", icon: Gauge, description: "Leave admin and return to Atai." },
  { href: "/settings", label: "Settings", icon: Settings, description: "Your account settings." },
  { href: "/settings/billing", label: "Your billing", icon: Wallet, description: "Your personal billing history." },
  { href: "/settings/profile", label: "Your profile", icon: Users, description: "Name, avatar, and account details." },
  { href: "/settings/security", label: "Your security", icon: Settings, description: "Password, sessions, and email." },
]

export function isAdminNavActive(pathname: string, href: string) {
  if (href === "/admin") return pathname === "/admin"
  return pathname === href || pathname.startsWith(`${href}/`)
}

export function allAdminNavItems() {
  return ADMIN_NAV.flatMap((group) => group.items)
}
