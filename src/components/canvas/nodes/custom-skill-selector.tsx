'use client'

import { useState, useRef, useCallback, useMemo } from 'react'
import { GripVertical, X, Search, Plus, Layers } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { getSkillsForPlugin, SKILL_BY_ID, type CustomSkill } from '@/lib/custom-skills'
import { cn } from '@/lib/utils'

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface CustomSkillSelectorProps {
  pluginId: string | null
  activeSkillIds: string[]
  onChange: (skillIds: string[]) => void
  /** User's jurisdiction — filters jurisdiction-tagged skills */
  jurisdiction?: string | null
}

// ---------------------------------------------------------------------------
// Draggable skill chip in the active stack
// ---------------------------------------------------------------------------

function SkillChip({
  skill,
  index,
  onRemove,
  onDragStart,
  onDragOver,
  onDrop,
  isDragTarget,
}: {
  skill: CustomSkill
  index: number
  onRemove: () => void
  onDragStart: (index: number) => void
  onDragOver: (e: React.DragEvent, index: number) => void
  onDrop: (index: number) => void
  isDragTarget: boolean
}) {
  return (
    <div
      draggable
      onDragStart={() => onDragStart(index)}
      onDragOver={(e) => onDragOver(e, index)}
      onDrop={() => onDrop(index)}
      className={cn(
        'flex items-center gap-1 rounded-md border bg-card px-1.5 py-1 cursor-grab active:cursor-grabbing transition-all',
        isDragTarget
          ? 'border-primary bg-primary/10'
          : 'border-border hover:border-muted-foreground/50'
      )}
    >
      <GripVertical className="size-3 text-muted-foreground shrink-0" />
      <span className="text-[11px] font-medium text-foreground truncate flex-1">
        {skill.label}
      </span>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation()
          onRemove()
        }}
        className="shrink-0 rounded-sm p-0.5 text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
      >
        <X className="size-2.5" />
      </button>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Available skill row in the picker
// ---------------------------------------------------------------------------

function SkillRow({
  skill,
  onAdd,
}: {
  skill: CustomSkill
  onAdd: () => void
}) {
  return (
    <button
      type="button"
      onClick={onAdd}
      className="flex items-start gap-2 w-full text-left rounded-md px-2 py-1.5 hover:bg-accent/50 transition-colors group"
    >
      <Plus className="size-3 mt-0.5 shrink-0 text-muted-foreground group-hover:text-primary transition-colors" />
      <div className="min-w-0 flex-1">
        <p className="text-[11px] font-medium text-foreground leading-tight">{skill.label}</p>
        <p className="text-[10px] text-muted-foreground leading-tight mt-0.5">{skill.description}</p>
      </div>
    </button>
  )
}

// ---------------------------------------------------------------------------
// Main component
// ---------------------------------------------------------------------------

export function CustomSkillSelector({
  pluginId,
  activeSkillIds,
  onChange,
  jurisdiction,
}: CustomSkillSelectorProps) {
  const [search, setSearch] = useState('')
  const [dragIndex, setDragIndex] = useState<number | null>(null)
  const [dropTarget, setDropTarget] = useState<number | null>(null)

  // Get skills available for this plugin, filtered by jurisdiction
  const availableSkills = useMemo(() => getSkillsForPlugin(pluginId, jurisdiction), [pluginId, jurisdiction])

  // Skills not yet active
  const inactiveSkills = useMemo(() => {
    const activeSet = new Set(activeSkillIds)
    return availableSkills.filter((s) => !activeSet.has(s.id))
  }, [availableSkills, activeSkillIds])

  // Filtered by search
  const filteredInactive = useMemo(() => {
    if (!search.trim()) return inactiveSkills
    const q = search.toLowerCase()
    return inactiveSkills.filter(
      (s) => s.label.toLowerCase().includes(q) || s.description.toLowerCase().includes(q)
    )
  }, [inactiveSkills, search])

  // Group filteredInactive into uncategorized + categorized sections.
  // Uncategorized skills render first without a header (backwards-compatible).
  // Categories render after in insertion order of first-seen category name.
  const grouped = useMemo(() => {
    const uncategorized: CustomSkill[] = []
    const categorized = new Map<string, CustomSkill[]>()
    for (const s of filteredInactive) {
      if (s.category) {
        const bucket = categorized.get(s.category)
        if (bucket) {
          bucket.push(s)
        } else {
          categorized.set(s.category, [s])
        }
      } else {
        uncategorized.push(s)
      }
    }
    return { uncategorized, categorized }
  }, [filteredInactive])

  // Active skills resolved to full objects
  const activeSkills = useMemo(
    () => activeSkillIds.map((id) => SKILL_BY_ID[id]).filter(Boolean) as CustomSkill[],
    [activeSkillIds]
  )

  // ---- Handlers ----

  const handleAdd = useCallback(
    (skillId: string) => {
      onChange([...activeSkillIds, skillId])
    },
    [activeSkillIds, onChange]
  )

  const handleRemove = useCallback(
    (index: number) => {
      const next = [...activeSkillIds]
      next.splice(index, 1)
      onChange(next)
    },
    [activeSkillIds, onChange]
  )

  // ---- Drag-to-reorder ----

  const handleDragStart = useCallback((index: number) => {
    setDragIndex(index)
  }, [])

  const handleDragOver = useCallback((e: React.DragEvent, index: number) => {
    e.preventDefault()
    setDropTarget(index)
  }, [])

  const handleDrop = useCallback(
    (targetIndex: number) => {
      if (dragIndex === null || dragIndex === targetIndex) {
        setDragIndex(null)
        setDropTarget(null)
        return
      }
      const next = [...activeSkillIds]
      const [moved] = next.splice(dragIndex, 1)
      next.splice(targetIndex, 0, moved)
      onChange(next)
      setDragIndex(null)
      setDropTarget(null)
    },
    [dragIndex, activeSkillIds, onChange]
  )

  const handleDragEnd = useCallback(() => {
    setDragIndex(null)
    setDropTarget(null)
  }, [])

  // ---- Render ----

  return (
    <div className="space-y-3" onDragEnd={handleDragEnd}>
      {/* Active skills stack */}
      <div>
        <div className="flex items-center gap-1.5 mb-1.5">
          <Layers className="size-3 text-muted-foreground" />
          <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
            Active Skills
          </span>
          {activeSkills.length > 0 && (
            <span className="rounded-full bg-primary/20 text-primary px-1.5 py-px text-[9px] font-bold">
              {activeSkills.length}
            </span>
          )}
        </div>

        {activeSkills.length === 0 ? (
          <div className="rounded-md border border-dashed border-border px-3 py-2">
            <p className="text-[10px] text-muted-foreground text-center">
              No custom skills active. Add skills below to focus this node&apos;s behaviour.
            </p>
          </div>
        ) : (
          <div className="flex flex-col gap-1">
            {activeSkills.map((skill, i) => (
              <SkillChip
                key={skill.id}
                skill={skill}
                index={i}
                onRemove={() => handleRemove(i)}
                onDragStart={handleDragStart}
                onDragOver={handleDragOver}
                onDrop={handleDrop}
                isDragTarget={dropTarget === i}
              />
            ))}
          </div>
        )}
      </div>

      {/* Available skills picker */}
      {availableSkills.length > 0 && (
        <div>
          <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground mb-1.5 block">
            Available Skills
          </span>

          {/* Search — only show if more than 4 skills available */}
          {inactiveSkills.length > 4 && (
            <div className="relative mb-1.5">
              <Search className="absolute left-2 top-1/2 -translate-y-1/2 size-3 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search skills..."
                className="h-7 pl-7 text-[11px]"
              />
            </div>
          )}

          <div className="max-h-40 overflow-y-auto space-y-0.5">
            {filteredInactive.length === 0 ? (
              <p className="text-[10px] text-muted-foreground text-center py-2">
                {inactiveSkills.length === 0 ? 'All available skills are active.' : 'No skills match your search.'}
              </p>
            ) : (
              <>
                {/* Uncategorized skills first — no header, preserves legacy layout */}
                {grouped.uncategorized.map((skill) => (
                  <SkillRow key={skill.id} skill={skill} onAdd={() => handleAdd(skill.id)} />
                ))}
                {/* Categorized sections — each with header; skip empty groups */}
                {Array.from(grouped.categorized.entries()).map(([category, skills]) => (
                  skills.length > 0 ? (
                    <div key={category} className="pt-1.5 first:pt-0">
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground px-2 block pb-0.5">
                        {category}
                      </span>
                      {skills.map((skill) => (
                        <SkillRow key={skill.id} skill={skill} onAdd={() => handleAdd(skill.id)} />
                      ))}
                    </div>
                  ) : null
                ))}
              </>
            )}
          </div>
        </div>
      )}

      {availableSkills.length === 0 && (
        <div className="rounded-md border border-dashed border-border px-3 py-2">
          <p className="text-[10px] text-muted-foreground text-center">
            {pluginId ? 'No custom skills available for this plugin.' : 'Select a plugin first.'}
          </p>
        </div>
      )}
    </div>
  )
}
