import { describe, it, expect } from "vitest"
import {
  selectRelevantPlugins,
  detectPlatformConnectors,
  buildComposerSystemPrompt,
  PLATFORM_CONNECTOR_ALIASES,
  type SourcePlugin,
} from "@/lib/composer/system-prompt"
import { CONNECTOR_PLUGIN_IDS } from "@/lib/execution/connector-executor"

/**
 * Composer connector-terminal tests.
 *
 * Greenfield prompts like "publish to X" used to terminate in a content
 * specialist (twitter-copy) because: the catalog was one flat list, the
 * lexical tokenizer drops tokens shorter than 3 chars (so "X" never matched
 * the Twitter connector), and the generalist fallback carried no social
 * delivery connectors. These tests pin the deterministic layer that fixes it:
 * platform-alias force-include plus a partitioned SPECIALISTS / CONNECTORS
 * catalog and a hardened DESTINATION rule.
 */

const fixtures: SourcePlugin[] = [
  {
    id: "twitter",
    name: "Twitter / X",
    description: "Post tweets, send DMs, manage your X presence",
  },
  {
    id: "twitter-copy",
    name: "Twitter Copywriter",
    description: "Write tweets, threads, and hooks",
  },
  {
    id: "article-writer",
    name: "Article Writer",
    description: "Write long-form articles and posts",
  },
  {
    id: "gmail",
    name: "Gmail",
    description: "Send and read email via Gmail",
  },
  {
    id: "slack",
    name: "Slack",
    description: "Send messages to Slack channels",
  },
]

describe("detectPlatformConnectors", () => {
  it('maps single-char "X" to the twitter connector (tokenize() would drop it)', () => {
    expect(detectPlatformConnectors("post to x")).toContain("twitter")
  })

  it('does NOT match "x" inside other words ("explain xenon")', () => {
    expect(detectPlatformConnectors("explain xenon")).not.toContain("twitter")
  })

  it("maps platform aliases to connector ids", () => {
    expect(detectPlatformConnectors("share on insta")).toContain("instagram")
    expect(detectPlatformConnectors("upload to YouTube")).toContain("youtube-connector")
    expect(detectPlatformConnectors("post on LinkedIn")).toContain("linkedin-connector")
    expect(detectPlatformConnectors("publish to Facebook")).toContain("facebook-pages")
    expect(detectPlatformConnectors("ping the discord")).toContain("discord")
    expect(detectPlatformConnectors("notify telegram")).toContain("telegram")
    expect(detectPlatformConnectors("send via whatsapp")).toContain("whatsapp")
    expect(detectPlatformConnectors("tweet the summary")).toContain("twitter")
  })

  it("returns nothing for prompts with no platform mention", () => {
    expect(detectPlatformConnectors("summarize my quarterly report")).toEqual([])
  })

  it("fans out to multiple connectors when the prompt names multiple platforms", () => {
    const matched = detectPlatformConnectors("post to X and LinkedIn")
    expect(matched).toContain("twitter")
    expect(matched).toContain("linkedin-connector")
  })

  it("drift guard: every alias connectorId exists in the executor SSOT", () => {
    // If a connector id is renamed in CONNECTOR_PLUGIN_IDS, the alias
    // force-include would silently no-op. Make that loud.
    const ssot = new Set<string>(CONNECTOR_PLUGIN_IDS)
    for (const { connectorId } of PLATFORM_CONNECTOR_ALIASES) {
      expect(ssot.has(connectorId), `alias connectorId "${connectorId}" missing from CONNECTOR_PLUGIN_IDS`).toBe(true)
    }
  })
})

describe("selectRelevantPlugins platform force-include", () => {
  it('includes the twitter connector for "publish it to X"', () => {
    const picked = selectRelevantPlugins(
      "write a post about Modular9 and publish it to X",
      fixtures
    )
    expect(picked.map((p) => p.id)).toContain("twitter")
  })

  it('does not force-include twitter for "explain xenon"', () => {
    const picked = selectRelevantPlugins("explain xenon", fixtures)
    expect(picked.map((p) => p.id)).not.toContain("twitter")
  })
})

describe("buildComposerSystemPrompt catalog partition", () => {
  const { systemPrompt } = buildComposerSystemPrompt({
    prompt: "write a post about Modular9 and publish it to X",
    plugins: fixtures,
    customSkills: [],
  })

  it("emits both SPECIALISTS and CONNECTORS sections", () => {
    expect(systemPrompt).toContain("AVAILABLE SPECIALISTS")
    expect(systemPrompt).toContain("AVAILABLE CONNECTORS")
  })

  it("serializes twitter under CONNECTORS and twitter-copy under SPECIALISTS", () => {
    const specIdx = systemPrompt.indexOf("AVAILABLE SPECIALISTS")
    const connIdx = systemPrompt.indexOf("AVAILABLE CONNECTORS")
    const skillsIdx = systemPrompt.indexOf("AVAILABLE CUSTOM SKILLS")
    expect(specIdx).toBeGreaterThan(-1)
    expect(connIdx).toBeGreaterThan(specIdx)
    expect(skillsIdx).toBeGreaterThan(connIdx)

    const specialistsSection = systemPrompt.slice(specIdx, connIdx)
    const connectorsSection = systemPrompt.slice(connIdx, skillsIdx)

    expect(specialistsSection).toContain('"id":"twitter-copy"')
    expect(specialistsSection).not.toContain('"id":"twitter",')
    expect(connectorsSection).toContain('"id":"twitter"')
    expect(connectorsSection).not.toContain('"id":"twitter-copy"')
    // gmail/slack are connectors by SSOT membership, never specialists.
    expect(connectorsSection).toContain('"id":"gmail"')
    expect(specialistsSection).toContain('"id":"article-writer"')
  })

  it("hardened DESTINATION rule names the social connector ids", () => {
    expect(systemPrompt).toContain("AVAILABLE CONNECTORS")
    for (const id of [
      "twitter",
      "instagram",
      "youtube-connector",
      "linkedin-connector",
      "facebook-pages",
    ]) {
      expect(systemPrompt).toContain(id)
    }
    // The rule must state that *-copy style plugins feed the connector.
    expect(systemPrompt).toMatch(/-copy/)
    const destIdx = systemPrompt.indexOf("DESTINATION")
    expect(destIdx).toBeGreaterThan(-1)
    const destSection = systemPrompt.slice(destIdx, systemPrompt.indexOf("VISUAL LAYOUT"))
    expect(destSection).toContain("AVAILABLE CONNECTORS")
    expect(destSection).toContain("youtube-connector")
  })
})

describe("buildComposerSystemPrompt legacy full catalog (filter: false)", () => {
  it("partitions the unfiltered catalog into SPECIALISTS and CONNECTORS too", () => {
    const { systemPrompt } = buildComposerSystemPrompt({
      prompt: "write a post about Modular9 and publish it to X",
      plugins: fixtures,
      customSkills: [],
      filter: false,
    })

    const specIdx = systemPrompt.indexOf("AVAILABLE SPECIALISTS")
    const connIdx = systemPrompt.indexOf("AVAILABLE CONNECTORS")
    const skillsIdx = systemPrompt.indexOf("AVAILABLE CUSTOM SKILLS")
    expect(specIdx).toBeGreaterThan(-1)
    expect(connIdx).toBeGreaterThan(specIdx)
    expect(skillsIdx).toBeGreaterThan(connIdx)

    const specialistsSection = systemPrompt.slice(specIdx, connIdx)
    const connectorsSection = systemPrompt.slice(connIdx, skillsIdx)

    // Same split as the filtered path: SSOT connectors land in CONNECTORS,
    // everything else in SPECIALISTS, full legacy entry shape preserved.
    expect(connectorsSection).toContain('"id":"twitter"')
    expect(connectorsSection).toContain('"id":"gmail"')
    expect(connectorsSection).toContain('"id":"slack"')
    expect(specialistsSection).toContain('"id":"twitter-copy"')
    expect(specialistsSection).toContain('"id":"article-writer"')
    expect(specialistsSection).not.toContain('"id":"twitter",')
  })
})
