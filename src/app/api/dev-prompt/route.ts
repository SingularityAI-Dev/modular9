import { NextRequest, NextResponse } from "next/server"
import { loadEnabledPlugins } from "@/lib/plugins/registry"
import { CUSTOM_SKILLS } from "@/lib/custom-skills"
import { buildComposerSystemPrompt } from "@/lib/composer/system-prompt"

export const dynamic = "force-dynamic"

// Dev-only: returns chatWithAgent's EXACT greenfield system prompt (filtered to
// the given ?prompt) so the Composer bake-off / byte-size UAT can replay it
// without auth or DB credentials. Shares buildComposerSystemPrompt with
// src/actions/agent.ts so the prompt rules can never drift. Returns 404 in prod.
//
// Query: ?prompt=<text>   the request prompt the filter scores against.
//
// Response includes both the filtered ("after") prompt and the legacy
// full-catalog ("before") byte size for an apples-to-apples comparison with
// identical rules text.
export async function GET(req: NextRequest) {
  if (process.env.NODE_ENV === "production") {
    return new NextResponse("Not Found", { status: 404 })
  }

  const prompt = req.nextUrl.searchParams.get("prompt") ?? ""
  const plugins = await loadEnabledPlugins()

  const after = buildComposerSystemPrompt({ prompt, plugins, customSkills: CUSTOM_SKILLS })
  const before = buildComposerSystemPrompt({ prompt, plugins, customSkills: CUSTOM_SKILLS, filter: false })

  return NextResponse.json({
    prompt,
    systemPrompt: after.systemPrompt,
    after: {
      bytes: after.systemPrompt.length,
      plugins: after.selectedPlugins.length,
      skills: after.selectedSkills.length,
      selectedPluginIds: after.selectedPlugins.map((p) => p.id),
    },
    before: {
      bytes: before.systemPrompt.length,
      plugins: before.selectedPlugins.length,
      skills: before.selectedSkills.length,
    },
  })
}
