"use client"

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { Check, X } from "lucide-react"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Button } from "@/components/ui/button"
import { saveJurisdiction } from "@/actions/credentials"

const JURISDICTIONS = [
  // Major regions
  { group: "Africa", items: [
    { value: "ZA", label: "South Africa" },
    { value: "NG", label: "Nigeria" },
    { value: "KE", label: "Kenya" },
    { value: "EG", label: "Egypt" },
  ]},
  { group: "Americas", items: [
    { value: "US", label: "United States" },
    { value: "CA", label: "Canada" },
    { value: "BR", label: "Brazil" },
    { value: "MX", label: "Mexico" },
  ]},
  { group: "Asia Pacific", items: [
    { value: "AU", label: "Australia" },
    { value: "SG", label: "Singapore" },
    { value: "IN", label: "India" },
    { value: "JP", label: "Japan" },
    { value: "AE", label: "UAE" },
  ]},
  { group: "Europe", items: [
    { value: "GB", label: "United Kingdom" },
    { value: "DE", label: "Germany" },
    { value: "FR", label: "France" },
    { value: "NL", label: "Netherlands" },
    { value: "EU", label: "European Union (GDPR)" },
  ]},
] as const

interface JurisdictionSelectorProps {
  currentJurisdiction: string | null
}

export function JurisdictionSelector({ currentJurisdiction }: JurisdictionSelectorProps) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()
  const [saved, setSaved] = useState(false)

  function handleChange(value: string) {
    setSaved(false)
    startTransition(async () => {
      await saveJurisdiction(value)
      setSaved(true)
      setTimeout(() => setSaved(false), 3000)
      router.refresh()
    })
  }

  function handleClear() {
    setSaved(false)
    startTransition(async () => {
      await saveJurisdiction(null)
      setSaved(true)
      setTimeout(() => setSaved(false), 3000)
      router.refresh()
    })
  }

  return (
    <div className="flex items-center gap-3">
      <Select
        value={currentJurisdiction ?? ""}
        onValueChange={handleChange}
        disabled={isPending}
      >
        <SelectTrigger className="w-64 h-8 text-sm">
          <SelectValue placeholder="No jurisdiction set" />
        </SelectTrigger>
        <SelectContent>
          {JURISDICTIONS.map((group, i) => (
            <SelectGroup key={group.group}>
              {i > 0 && <SelectSeparator />}
              <SelectLabel className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground/70">
                {group.group}
              </SelectLabel>
              {group.items.map((item) => (
                <SelectItem key={item.value} value={item.value}>
                  {item.label}
                </SelectItem>
              ))}
            </SelectGroup>
          ))}
        </SelectContent>
      </Select>
      {currentJurisdiction && (
        <Button
          variant="ghost"
          size="icon"
          className="h-8 w-8"
          onClick={handleClear}
          disabled={isPending}
          title="Clear jurisdiction"
        >
          <X className="h-3.5 w-3.5" />
        </Button>
      )}
      {isPending && (
        <span className="text-xs text-muted-foreground">Saving...</span>
      )}
      {saved && !isPending && (
        <span className="flex items-center gap-1 text-xs text-green-400">
          <Check className="h-3 w-3" />
          Saved
        </span>
      )}
    </div>
  )
}
