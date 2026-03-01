import { auth } from "@/lib/auth"
import { type Session } from "next-auth"
import { Sidebar } from "@/components/shell/sidebar"
import { TopBar } from "@/components/shell/top-bar"
import VersionBanner from "@/components/version-banner"

export default async function PlatformLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const session = await auth()

  return (
    <div className="flex h-screen flex-col bg-background text-foreground overflow-hidden">
      {/* Version update banner — self-host mode only, dismissable */}
      <VersionBanner />
      <div className="flex flex-1 min-h-0">
        <Sidebar />
        <div className="flex flex-col flex-1 min-w-0">
          <TopBar user={(session?.user ?? { id: "guest", name: "Guest", email: "" }) as Session["user"]} />
          <main className="flex-1 overflow-auto">
            {children}
          </main>
        </div>
      </div>
    </div>
  )
}
