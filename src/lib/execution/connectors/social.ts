/**
 * Social platform connectors: X/Twitter, LinkedIn, Instagram, YouTube,
 *
 * Facebook Pages, plus the shared socialApiCall wrapper.
 */

import type { ConnectorConfig, ConnectorResult } from "./types"
import { mergedSignal } from "./http"

export async function socialApiCall(
  url: string,
  opts: RequestInit,
  platform: string,
  signal?: AbortSignal,
  timeoutMs?: number
): Promise<ConnectorResult> {
  const merged = mergedSignal(signal, timeoutMs)
  try {
    const res = await fetch(url, { ...opts, signal: merged.signal })
    const text = await res.text()
    let data: unknown = text
    try { data = JSON.parse(text) } catch { /* keep as string */ }

    if (res.ok) return { success: true, data, raw: text }

    // Human-readable error messages for social API status codes
    switch (res.status) {
      case 429: {
        const retryAfter = res.headers.get('retry-after') || 'unknown'
        return { success: false, data, raw: `Rate limit hit. Retry after ${retryAfter} seconds.` }
      }
      case 401:
        return { success: false, data, raw: 'Access token expired or invalid.' }
      case 403:
        return { success: false, data, raw: 'Insufficient permissions for this action.' }
      default:
        return { success: false, data, raw: `${platform} API error (${res.status}): ${text.slice(0, 500)}` }
    }
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unknown error'
    if (message.includes('abort') || message.includes('timeout')) {
      return { success: false, data: null, raw: `${platform} API request timed out.` }
    }
    return { success: false, data: null, raw: `${platform} connection failed: ${message}` }
  } finally {
    merged.cleanup()
  }
}

// ---------------------------------------------------------------------------
// Twitter / X (API v2)
// TODO: OAuth flow Phase 3 —
// redirect to provider, store token via BYOK system
// ---------------------------------------------------------------------------

export async function executeTwitter(
  config: ConnectorConfig,
  upstream: string,
  signal?: AbortSignal,
  timeout?: number
): Promise<ConnectorResult> {
  const bearerToken = config.auth.bearer_token || config.auth.access_token
  if (!bearerToken) return { success: false, data: null, raw: 'Twitter Bearer Token is required' }

  const headers: Record<string, string> = {
    Authorization: `Bearer ${bearerToken}`,
    'Content-Type': 'application/json',
  }

  switch (config.action) {
    case 'post_tweet': {
      const text = (config.params.text || upstream || '').slice(0, 280)
      return socialApiCall('https://api.twitter.com/2/tweets', {
        method: 'POST',
        headers,
        body: JSON.stringify({ text }),
      }, 'Twitter', signal, timeout)
    }

    case 'create_thread': {
      // Post tweets sequentially, each replying to the previous
      let tweets: string[] = []
      try { tweets = JSON.parse(config.params.tweets || '[]') } catch { /* ignore */ }
      if (tweets.length === 0 && upstream) {
        // Split upstream into 280-char chunks as fallback
        const content = upstream
        tweets = []
        for (let i = 0; i < content.length; i += 280) {
          tweets.push(content.slice(i, i + 280))
        }
      }
      if (tweets.length === 0) return { success: false, data: null, raw: 'No tweets provided for thread' }

      const tweetIds: string[] = []
      let replyTo: string | null = null

      for (const tweetText of tweets) {
        const body: Record<string, unknown> = { text: tweetText.slice(0, 280) }
        if (replyTo) {
          body.reply = { in_reply_to_tweet_id: replyTo }
        }

        const res = await socialApiCall('https://api.twitter.com/2/tweets', {
          method: 'POST',
          headers,
          body: JSON.stringify(body),
        }, 'Twitter', signal, timeout)

        if (!res.success) return res

        const tweetData = res.data as { data?: { id?: string } }
        const tweetId = tweetData?.data?.id
        if (tweetId) {
          tweetIds.push(tweetId)
          replyTo = tweetId
        }
      }

      return { success: true, data: { tweetIds }, raw: JSON.stringify({ tweetIds }) }
    }

    case 'schedule_tweet': {
      // Twitter API v2 does not support scheduling natively via basic tier.
      // We post with scheduled_at if available (premium), otherwise return instructions.
      const text = (config.params.text || upstream || '').slice(0, 280)
      const scheduledFor = config.params.scheduledFor || config.params.scheduled_for
      if (!scheduledFor) return { success: false, data: null, raw: 'scheduledFor timestamp is required (ISO 8601)' }

      return socialApiCall('https://api.twitter.com/2/tweets', {
        method: 'POST',
        headers,
        body: JSON.stringify({ text, scheduled_at: scheduledFor }),
      }, 'Twitter', signal, timeout)
    }

    case 'get_analytics': {
      const tweetId = config.params.tweetId || config.params.tweet_id
      if (!tweetId) return { success: false, data: null, raw: 'Tweet ID is required' }

      const fields = 'public_metrics,organic_metrics,non_public_metrics'
      return socialApiCall(`https://api.twitter.com/2/tweets/${tweetId}?tweet.fields=${fields}`, {
        method: 'GET',
        headers,
      }, 'Twitter', signal, timeout)
    }

    default:
      return { success: false, data: null, raw: `Unknown Twitter action: ${config.action}` }
  }
}

// ---------------------------------------------------------------------------
// LinkedIn (API v2)
// TODO: OAuth flow Phase 3 —
// redirect to provider, store token via BYOK system
// ---------------------------------------------------------------------------

export async function executeLinkedIn(
  config: ConnectorConfig,
  upstream: string,
  signal?: AbortSignal,
  timeout?: number
): Promise<ConnectorResult> {
  const accessToken = config.auth.access_token
  if (!accessToken) return { success: false, data: null, raw: 'LinkedIn access token is required' }

  const organizationId = config.auth.organization_id || config.params.organization_id

  const headers: Record<string, string> = {
    Authorization: `Bearer ${accessToken}`,
    'Content-Type': 'application/json',
    'X-Restli-Protocol-Version': '2.0.0',
    'LinkedIn-Version': '202401',
  }

  // Resolve the author URN — person or organization
  async function getAuthorUrn(): Promise<string | null> {
    if (organizationId) return `urn:li:organization:${organizationId}`

    // Get person URN via /me endpoint
    const meRes = await socialApiCall('https://api.linkedin.com/v2/userinfo', {
      method: 'GET',
      headers,
    }, 'LinkedIn', signal, timeout)

    if (!meRes.success) return null
    const me = meRes.data as { sub?: string }
    return me?.sub ? `urn:li:person:${me.sub}` : null
  }

  switch (config.action) {
    case 'post_update':
    case 'create_post': {
      const authorUrn = await getAuthorUrn()
      if (!authorUrn) return { success: false, data: null, raw: 'Could not resolve LinkedIn author identity' }

      const visibility = config.params.visibility || 'PUBLIC'
      const text = upstream || config.params.text || ''

      return socialApiCall('https://api.linkedin.com/v2/ugcPosts', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          author: authorUrn,
          lifecycleState: 'PUBLISHED',
          specificContent: {
            'com.linkedin.ugc.ShareContent': {
              shareCommentary: { text },
              shareMediaCategory: 'NONE',
            },
          },
          visibility: { 'com.linkedin.ugc.MemberNetworkVisibility': visibility },
        }),
      }, 'LinkedIn', signal, timeout)
    }

    case 'post_article':
    case 'share_article': {
      const authorUrn = await getAuthorUrn()
      if (!authorUrn) return { success: false, data: null, raw: 'Could not resolve LinkedIn author identity' }

      const text = upstream || config.params.text || ''
      const url = config.params.url || ''
      const title = config.params.title || ''

      const media = url ? [{
        status: 'READY' as const,
        originalUrl: url,
        title: { text: title },
        description: { text: text.slice(0, 200) },
      }] : []

      return socialApiCall('https://api.linkedin.com/v2/ugcPosts', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          author: authorUrn,
          lifecycleState: 'PUBLISHED',
          specificContent: {
            'com.linkedin.ugc.ShareContent': {
              shareCommentary: { text },
              shareMediaCategory: url ? 'ARTICLE' : 'NONE',
              media,
            },
          },
          visibility: { 'com.linkedin.ugc.MemberNetworkVisibility': 'PUBLIC' },
        }),
      }, 'LinkedIn', signal, timeout)
    }

    case 'schedule_post': {
      // LinkedIn API does not natively support scheduled posts.
      // Return the content formatted for later posting.
      const text = upstream || config.params.text || ''
      const scheduledFor = config.params.scheduledFor || config.params.scheduled_for
      if (!scheduledFor) return { success: false, data: null, raw: 'scheduledFor timestamp is required (ISO 8601)' }

      return {
        success: true,
        data: { scheduled: true, scheduledFor, text, note: 'LinkedIn API does not support native scheduling. Use a cron trigger to post at the scheduled time.' },
        raw: JSON.stringify({ scheduled: true, scheduledFor }),
      }
    }

    case 'get_analytics': {
      const postId = config.params.postId || config.params.post_id
      if (!postId) return { success: false, data: null, raw: 'Post ID (URN) is required' }

      const urn = postId.startsWith('urn:') ? postId : `urn:li:share:${postId}`
      return socialApiCall(`https://api.linkedin.com/v2/socialActions/${encodeURIComponent(urn)}`, {
        method: 'GET',
        headers,
      }, 'LinkedIn', signal, timeout)
    }

    default:
      return { success: false, data: null, raw: `Unknown LinkedIn action: ${config.action}` }
  }
}

// ---------------------------------------------------------------------------
// Instagram (Graph API — requires Facebook Business)
// TODO: OAuth flow Phase 3 —
// redirect to provider, store token via BYOK system
// ---------------------------------------------------------------------------

// Images must be publicly accessible URLs.
// Local file upload not supported by Instagram Graph API.

export async function executeInstagram(
  config: ConnectorConfig,
  upstream: string,
  signal?: AbortSignal,
  timeout?: number
): Promise<ConnectorResult> {
  const accessToken = config.auth.access_token
  const igAccountId = config.auth.ig_user_id || config.params.instagram_account_id
  if (!accessToken) return { success: false, data: null, raw: 'Instagram access token is required' }
  if (!igAccountId) return { success: false, data: null, raw: 'Instagram Account ID is required' }

  const base = `https://graph.facebook.com/v19.0/${igAccountId}`

  switch (config.action) {
    case 'create_post':
    case 'create_media': {
      const imageUrl = config.params.image_url || config.params.imageUrl
      if (!imageUrl) return { success: false, data: null, raw: 'Image URL is required (must be publicly accessible)' }

      const caption = upstream || config.params.caption || ''

      // Step 1: Create media container
      const containerRes = await socialApiCall(
        `${base}/media?image_url=${encodeURIComponent(imageUrl)}&caption=${encodeURIComponent(caption)}&access_token=${accessToken}`,
        { method: 'POST' },
        'Instagram', signal, timeout
      )
      if (!containerRes.success) return containerRes

      const containerId = (containerRes.data as { id?: string })?.id
      if (!containerId) return { success: false, data: containerRes.data, raw: 'No media container ID returned' }

      // Step 2: Publish the container
      return socialApiCall(
        `${base}/media_publish?creation_id=${containerId}&access_token=${accessToken}`,
        { method: 'POST' },
        'Instagram', signal, timeout
      )
    }

    case 'create_carousel': {
      let imageUrls: string[] = []
      try { imageUrls = JSON.parse(config.params.image_urls || config.params.imageUrls || '[]') } catch { /* ignore */ }
      if (imageUrls.length < 2) return { success: false, data: null, raw: 'Carousel requires at least 2 image URLs' }
      if (imageUrls.length > 10) return { success: false, data: null, raw: 'Carousel supports maximum 10 images' }

      const caption = upstream || config.params.caption || ''

      // Step 1: Create individual media containers for each image
      const childIds: string[] = []
      for (const imgUrl of imageUrls) {
        const childRes = await socialApiCall(
          `${base}/media?image_url=${encodeURIComponent(imgUrl)}&is_carousel_item=true&access_token=${accessToken}`,
          { method: 'POST' },
          'Instagram', signal, timeout
        )
        if (!childRes.success) return childRes
        const childId = (childRes.data as { id?: string })?.id
        if (childId) childIds.push(childId)
      }

      // Step 2: Create carousel container
      const childrenParam = childIds.join(',')
      const carouselRes = await socialApiCall(
        `${base}/media?media_type=CAROUSEL&children=${childrenParam}&caption=${encodeURIComponent(caption)}&access_token=${accessToken}`,
        { method: 'POST' },
        'Instagram', signal, timeout
      )
      if (!carouselRes.success) return carouselRes

      const carouselId = (carouselRes.data as { id?: string })?.id
      if (!carouselId) return { success: false, data: carouselRes.data, raw: 'No carousel container ID returned' }

      // Step 3: Publish
      return socialApiCall(
        `${base}/media_publish?creation_id=${carouselId}&access_token=${accessToken}`,
        { method: 'POST' },
        'Instagram', signal, timeout
      )
    }

    case 'schedule_post': {
      const imageUrl = config.params.image_url || config.params.imageUrl
      if (!imageUrl) return { success: false, data: null, raw: 'Image URL is required for scheduled post' }

      const caption = upstream || config.params.caption || ''
      const scheduledFor = config.params.scheduledFor || config.params.scheduled_for
      if (!scheduledFor) return { success: false, data: null, raw: 'scheduledFor timestamp is required (Unix epoch)' }

      // Instagram Graph API supports scheduled publishing via published=false + scheduled_publish_time
      const publishTime = isNaN(Number(scheduledFor))
        ? Math.floor(new Date(scheduledFor).getTime() / 1000)
        : Number(scheduledFor)

      const containerRes = await socialApiCall(
        `${base}/media?image_url=${encodeURIComponent(imageUrl)}&caption=${encodeURIComponent(caption)}&published=false&scheduled_publish_time=${publishTime}&access_token=${accessToken}`,
        { method: 'POST' },
        'Instagram', signal, timeout
      )
      if (!containerRes.success) return containerRes

      const containerId = (containerRes.data as { id?: string })?.id
      if (!containerId) return { success: false, data: containerRes.data, raw: 'No scheduled container ID returned' }

      return socialApiCall(
        `${base}/media_publish?creation_id=${containerId}&access_token=${accessToken}`,
        { method: 'POST' },
        'Instagram', signal, timeout
      )
    }

    case 'get_insights': {
      const mediaId = config.params.mediaId || config.params.media_id
      if (!mediaId) return { success: false, data: null, raw: 'Media ID is required' }

      const metrics = 'impressions,reach,engagement,saved'
      return socialApiCall(
        `https://graph.facebook.com/v19.0/${mediaId}/insights?metric=${metrics}&access_token=${accessToken}`,
        { method: 'GET' },
        'Instagram', signal, timeout
      )
    }

    default:
      return { success: false, data: null, raw: `Unknown Instagram action: ${config.action}` }
  }
}

// ---------------------------------------------------------------------------
// YouTube (Data API v3)
// TODO: OAuth flow Phase 3 —
// redirect to provider, store token via BYOK system
// ---------------------------------------------------------------------------

export async function executeYouTube(
  config: ConnectorConfig,
  upstream: string,
  signal?: AbortSignal,
  timeout?: number
): Promise<ConnectorResult> {
  const accessToken = config.auth.access_token
  if (!accessToken) return { success: false, data: null, raw: 'YouTube OAuth access token is required' }

  const headers: Record<string, string> = {
    Authorization: `Bearer ${accessToken}`,
    'Content-Type': 'application/json',
  }

  switch (config.action) {
    case 'upload_video': {
      // Full resumable upload in Phase 3
      // For now, initiate a resumable upload session and return the upload URL
      const title = config.params.title || 'Modular9 Upload'
      const description = upstream || config.params.description || ''
      const tags = config.params.tags ? config.params.tags.split(',').map((t) => t.trim()) : []
      const categoryId = config.params.categoryId || config.params.category_id || '22' // People & Blogs
      const privacyStatus = config.params.privacyStatus || config.params.privacy_status || 'private'

      const metadata = {
        snippet: {
          title,
          description,
          tags,
          categoryId,
        },
        status: {
          privacyStatus,
          selfDeclaredMadeForKids: false,
        },
      }

      // Initiate resumable upload
      const merged = mergedSignal(signal, timeout)
      let initRes: Response
      try {
        initRes = await fetch(
          'https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status',
          {
            method: 'POST',
            headers: {
              ...headers,
              'X-Upload-Content-Type': 'video/*',
            },
            body: JSON.stringify(metadata),
            signal: merged.signal,
          }
        )

        if (!initRes.ok) {
          const errText = await initRes.text()
          switch (initRes.status) {
            case 429:
              return { success: false, data: null, raw: 'Rate limit hit. Retry after a few minutes.' }
            case 401:
              return { success: false, data: null, raw: 'Access token expired or invalid.' }
            case 403:
              return { success: false, data: null, raw: 'Insufficient permissions for this action.' }
            default:
              return { success: false, data: null, raw: `YouTube API error (${initRes.status}): ${errText.slice(0, 500)}` }
          }
        }
      } finally {
        merged.cleanup()
      }

      const uploadUrl = initRes.headers.get('location')
      return {
        success: true,
        data: {
          uploadUrl,
          status: 'upload_session_created',
          note: 'Resumable upload session initiated. Send video data to the uploadUrl via PUT. Full resumable upload in Phase 3.',
        },
        raw: JSON.stringify({ uploadUrl, status: 'upload_session_created' }),
      }
    }

    case 'update_metadata': {
      const videoId = config.params.videoId || config.params.video_id
      if (!videoId) return { success: false, data: null, raw: 'Video ID is required' }

      const snippet: Record<string, unknown> = { }
      if (config.params.title) snippet.title = config.params.title
      if (config.params.description || upstream) snippet.description = upstream || config.params.description
      if (config.params.tags) snippet.tags = config.params.tags.split(',').map((t) => t.trim())

      // YouTube requires categoryId in snippet updates
      if (!snippet.categoryId) snippet.categoryId = config.params.categoryId || '22'

      return socialApiCall(
        'https://www.googleapis.com/youtube/v3/videos?part=snippet',
        {
          method: 'PUT',
          headers,
          body: JSON.stringify({ id: videoId, snippet }),
        },
        'YouTube', signal, timeout
      )
    }

    case 'get_analytics': {
      const videoId = config.params.videoId || config.params.video_id
      if (!videoId) return { success: false, data: null, raw: 'Video ID is required' }

      // Use YouTube Data API for basic stats (analytics API requires separate scope)
      const qs = new URLSearchParams({
        part: 'statistics,snippet',
        id: videoId,
      })
      return socialApiCall(
        `https://www.googleapis.com/youtube/v3/videos?${qs}`,
        { method: 'GET', headers },
        'YouTube', signal, timeout
      )
    }

    case 'add_to_playlist': {
      const videoId = config.params.videoId || config.params.video_id
      const playlistId = config.params.playlistId || config.params.playlist_id
      if (!videoId) return { success: false, data: null, raw: 'Video ID is required' }
      if (!playlistId) return { success: false, data: null, raw: 'Playlist ID is required' }

      return socialApiCall(
        'https://www.googleapis.com/youtube/v3/playlistItems?part=snippet',
        {
          method: 'POST',
          headers,
          body: JSON.stringify({
            snippet: {
              playlistId,
              resourceId: { kind: 'youtube#video', videoId },
            },
          }),
        },
        'YouTube', signal, timeout
      )
    }

    default:
      return { success: false, data: null, raw: `Unknown YouTube action: ${config.action}` }
  }
}

// ---------------------------------------------------------------------------
// Facebook Pages (Graph API)
// TODO: OAuth flow Phase 3 —
// redirect to provider, store token via BYOK system
// ---------------------------------------------------------------------------

export async function executeFacebookPages(
  config: ConnectorConfig,
  upstream: string,
  signal?: AbortSignal,
  timeout?: number
): Promise<ConnectorResult> {
  const accessToken = config.auth.page_access_token || config.auth.access_token
  const pageId = config.auth.page_id || config.params.page_id
  if (!accessToken) return { success: false, data: null, raw: 'Facebook Page Access Token is required' }
  if (!pageId) return { success: false, data: null, raw: 'Facebook Page ID is required' }

  const base = `https://graph.facebook.com/v19.0/${pageId}`

  switch (config.action) {
    case 'post_to_page':
    case 'create_post': {
      const message = upstream || config.params.message || ''
      const link = config.params.link || ''

      const body: Record<string, string> = { message, access_token: accessToken }
      if (link) body.link = link

      return socialApiCall(`${base}/feed`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      }, 'Facebook', signal, timeout)
    }

    case 'schedule_post': {
      const message = upstream || config.params.message || ''
      const scheduledFor = config.params.scheduledFor || config.params.scheduled_for
      if (!scheduledFor) return { success: false, data: null, raw: 'scheduledFor timestamp is required (Unix epoch)' }

      const publishTime = isNaN(Number(scheduledFor))
        ? Math.floor(new Date(scheduledFor).getTime() / 1000)
        : Number(scheduledFor)

      return socialApiCall(`${base}/feed`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message,
          published: false,
          scheduled_publish_time: publishTime,
          access_token: accessToken,
        }),
      }, 'Facebook', signal, timeout)
    }

    case 'share_link': {
      const link = config.params.link || config.params.url || ''
      const message = upstream || config.params.message || ''
      if (!link) return { success: false, data: null, raw: 'Link URL is required' }

      return socialApiCall(`${base}/feed`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message, link, access_token: accessToken }),
      }, 'Facebook', signal, timeout)
    }

    case 'get_page_insights': {
      const metric = config.params.metric || 'page_impressions,page_engaged_users'
      const period = config.params.period || 'day'

      return socialApiCall(
        `${base}/insights?metric=${encodeURIComponent(metric)}&period=${period}&access_token=${accessToken}`,
        { method: 'GET' },
        'Facebook', signal, timeout
      )
    }

    default:
      return { success: false, data: null, raw: `Unknown Facebook Pages action: ${config.action}` }
  }
}

// ---------------------------------------------------------------------------
// Webhook — universal HTTP connector
// ---------------------------------------------------------------------------
