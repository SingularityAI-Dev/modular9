import Link from "next/link"
import { ArrowLeft } from "lucide-react"
import { redirect, notFound } from "next/navigation"
import { auth } from "@/lib/auth"
import { Separator } from "@/components/ui/separator"
import { listKnowledgeBasesForUser } from "@/lib/knowledge-base/list"
import { KbList } from "@/components/settings/kb/kb-list"
import { isKnowledgeBaseEnabled } from "@/lib/feature-flags"

export const dynamic = "force-dynamic"

export default async function KnowledgeBasesPage() {
  if (!isKnowledgeBaseEnabled()) notFound()
  const session = await auth()
  if (!session?.user?.id) redirect("/login")

  const bases = await listKnowledgeBasesForUser(session.user.id)

  return (
    <div className="max-w-5xl mx-auto py-8 px-4 space-y-8">
      <div className="flex items-center gap-3">
        <Link
          href="/settings"
          className="rounded-md p-1.5 text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
          aria-label="Back to settings"
        >
          <ArrowLeft className="h-4 w-4" />
        </Link>
        <div>
          <h1 className="text-lg font-semibold text-foreground">Knowledge Bases</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Upload documents and ground specialist outputs in your own content.
          </p>
        </div>
      </div>

      <Separator />

      <KbList bases={bases} />
    </div>
  )
}
