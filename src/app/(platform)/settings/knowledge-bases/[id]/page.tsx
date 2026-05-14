import Link from "next/link"
import { ArrowLeft } from "lucide-react"
import { redirect, notFound } from "next/navigation"
import { auth } from "@/lib/auth"
import { Separator } from "@/components/ui/separator"
import { getKnowledgeBaseDetail } from "@/lib/knowledge-base/detail"
import { KbDetailView } from "@/components/settings/kb/kb-detail-view"
import { isKnowledgeBaseEnabled } from "@/lib/feature-flags"

export const dynamic = "force-dynamic"

// Next.js 15: params is async
export default async function KnowledgeBaseDetailPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  if (!isKnowledgeBaseEnabled()) notFound()
  const session = await auth()
  if (!session?.user?.id) redirect("/login")

  const { id } = await params
  const kb = await getKnowledgeBaseDetail(session.user.id, id)
  if (!kb) notFound()

  return (
    <div className="max-w-5xl mx-auto py-8 px-4 space-y-8">
      <div className="flex items-center gap-3">
        <Link
          href="/settings/knowledge-bases"
          className="rounded-md p-1.5 text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
          aria-label="Back to knowledge bases"
        >
          <ArrowLeft className="h-4 w-4" />
        </Link>
      </div>

      <Separator />

      <KbDetailView kb={kb} />
    </div>
  )
}
