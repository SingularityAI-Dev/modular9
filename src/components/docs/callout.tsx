import { Info, AlertTriangle, Lightbulb, XCircle } from "lucide-react"
import { cn } from "@/lib/utils"

type CalloutType = "info" | "warning" | "tip" | "danger"

interface CalloutProps {
  type?: CalloutType
  title?: string
  children: React.ReactNode
}

const typeConfig: Record<
  CalloutType,
  {
    icon: React.ElementType
    borderColor: string
    bgColor: string
    iconColor: string
    defaultTitle: string
  }
> = {
  info: {
    icon: Info,
    borderColor: "border-l-[oklch(0.6_0.15_250)]",
    bgColor: "bg-[oklch(0.6_0.15_250/0.08)]",
    iconColor: "text-[oklch(0.6_0.15_250)]",
    defaultTitle: "Info",
  },
  warning: {
    icon: AlertTriangle,
    borderColor: "border-l-[oklch(0.7_0.15_80)]",
    bgColor: "bg-[oklch(0.7_0.15_80/0.08)]",
    iconColor: "text-[oklch(0.7_0.15_80)]",
    defaultTitle: "Warning",
  },
  tip: {
    icon: Lightbulb,
    borderColor: "border-l-[oklch(0.6_0.15_150)]",
    bgColor: "bg-[oklch(0.6_0.15_150/0.08)]",
    iconColor: "text-[oklch(0.6_0.15_150)]",
    defaultTitle: "Tip",
  },
  danger: {
    icon: XCircle,
    borderColor: "border-l-[oklch(0.6_0.2_25)]",
    bgColor: "bg-[oklch(0.6_0.2_25/0.08)]",
    iconColor: "text-[oklch(0.6_0.2_25)]",
    defaultTitle: "Danger",
  },
}

export function Callout({ type = "info", title, children }: CalloutProps) {
  const config = typeConfig[type]
  const Icon = config.icon
  const displayTitle = title ?? config.defaultTitle

  return (
    <div
      className={cn(
        "my-6 rounded-r-lg border-l-4 px-5 py-4",
        config.borderColor,
        config.bgColor
      )}
    >
      <div className="flex items-start gap-3">
        <Icon
          className={cn("mt-0.5 h-4 w-4 shrink-0", config.iconColor)}
          aria-hidden="true"
        />
        <div className="min-w-0">
          <p className={cn("mb-1 text-sm font-semibold", config.iconColor)}>
            {displayTitle}
          </p>
          <div className="text-sm leading-6 text-muted-foreground [&>p]:mt-0">
            {children}
          </div>
        </div>
      </div>
    </div>
  )
}
