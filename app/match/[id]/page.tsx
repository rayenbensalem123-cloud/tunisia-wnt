import type { Metadata } from "next"
import { MatchPreview } from "./preview"

export const metadata: Metadata = { title: "Match preview · Tunisia WNT" }

export default async function MatchPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return <MatchPreview id={id} />
}
