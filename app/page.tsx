import LandingPage from "@/components/landing/landing-page"
import { getLandingShowcase } from "@/lib/site-settings"

export const dynamic = "force-dynamic"

export default async function HomePage() {
  const showcase = await getLandingShowcase()
  return <LandingPage showcase={showcase} />
}
