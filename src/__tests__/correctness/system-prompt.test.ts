import { describe, it, expect } from "vitest"
import {
  selectRelevantPlugins,
  detectPlatformConnectors,
  buildComposerSystemPrompt,
  type SourcePlugin,
} from "@/lib/composer/system-prompt"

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
