import { describe, expect, it } from "vitest"

import {
  mapByPaths,
  mapSeedance,
  mapSeedanceSource,
  urls,
} from "@/generation/catalog/mappers"
import type { GenerationPlane, MediaRole } from "@/generation/catalog/types"

function media(role: MediaRole, count = 1) {
  return Array.from({ length: count }, (_, n) => ({
    id: `${role}-${n}`,
    role,
    url: `https://cdn.example.com/${role}-${n}`,
  }))
}

function plane(
  roles: Partial<Record<MediaRole, number>> = {},
  settings: Record<string, unknown> = {},
  text = "A cat"
): GenerationPlane {
  return {
    model: "test",
    prompt: { text },
    media: Object.fromEntries(
      Object.entries(roles).map(([role, count]) => [
        role,
        media(role as MediaRole, count),
      ])
    ),
    settings,
  }
}

const spec = {
  text: "t2v",
  image: "i2v",
  firstLast: "fl2v",
  reference: "r2v",
}

describe("urls", () => {
  it("lists urls for a role and is empty when absent", () => {
    expect(urls(plane({ reference: 2 }), "reference")).toEqual([
      "https://cdn.example.com/reference-0",
      "https://cdn.example.com/reference-1",
    ])
    expect(urls(plane(), "start")).toEqual([])
  })
})

describe("mapByPaths", () => {
  it("routes prompt-only planes to the text path with set settings only", () => {
    const result = mapByPaths(
      plane({}, { aspectRatio: "16:9", duration: 5 }),
      spec
    )
    expect(result).toEqual({
      path: "t2v",
      body: { prompt: "A cat", aspect_ratio: "16:9", duration: 5 },
    })
  })

  it("prefers first/last frames when a frame is attached", () => {
    const result = mapByPaths(
      plane({ start: 1, end: 1 }, { resolution: "720p" }),
      spec
    )
    expect(result.path).toBe("fl2v")
    expect(result.body).toMatchObject({
      resolution: "720p",
      first_frame_url: "https://cdn.example.com/start-0",
      last_frame_url: "https://cdn.example.com/end-0",
    })
  })

  it("uses the image path for a start frame when no first/last path exists", () => {
    const result = mapByPaths(plane({ start: 1, end: 1 }), {
      image: "i2v",
      text: "t2v",
    })
    expect(result).toEqual({
      path: "i2v",
      body: {
        prompt: "A cat",
        image_url: "https://cdn.example.com/start-0",
        last_image_url: "https://cdn.example.com/end-0",
      },
    })
  })

  it("sends references to the reference path", () => {
    const result = mapByPaths(plane({ reference: 2, video: 1 }), spec)
    expect(result.path).toBe("r2v")
    expect(result.body.image_urls).toHaveLength(2)
    expect(result.body.video_urls).toEqual(["https://cdn.example.com/video-0"])
  })

  it("folds image references into the text path when there is no reference path", () => {
    expect(mapByPaths(plane({ reference: 1 }), { text: "t2i" })).toEqual({
      path: "t2i",
      body: {
        prompt: "A cat",
        image_urls: ["https://cdn.example.com/reference-0"],
      },
    })
  })

  it("falls back to whichever single path exists", () => {
    expect(mapByPaths(plane(), { image: "only-image" }).path).toBe("only-image")
    expect(mapByPaths(plane(), { reference: "only-ref" }).path).toBe("only-ref")
    expect(mapByPaths(plane(), { firstLast: "only-fl" }).path).toBe("only-fl")
    expect(() => mapByPaths(plane(), {})).toThrow("Model has no platform path")
  })
})

describe("mapSeedance", () => {
  const settings = {
    resolution: "720p",
    generateAudio: true,
    duration: 5,
    aspectRatio: "16:9",
    bitrateMode: "high",
  }

  it("maps prompt-only planes to text-to-video", () => {
    expect(mapSeedance(plane({}, settings, "  Waves  "), "sd")).toEqual({
      path: "sd/text-to-video",
      body: {
        prompt: "Waves",
        resolution: "720p",
        generate_audio: true,
        duration: 5,
        bitrate_mode: "high",
        aspect_ratio: "16:9",
      },
    })
  })

  it("maps frames to image-to-video", () => {
    const result = mapSeedance(plane({ start: 1, end: 1 }, settings), "sd")
    expect(result.path).toBe("sd/image-to-video")
    expect(result.body).toMatchObject({
      image_url: "https://cdn.example.com/start-0",
      end_image_url: "https://cdn.example.com/end-0",
    })
    expect(result.body).not.toHaveProperty("aspect_ratio")
  })

  it("maps references to reference-to-video without a prompt", () => {
    const result = mapSeedance(
      plane({ reference: 1, video: 1, audio: 1 }, { resolution: "480p" }, " "),
      "sd"
    )
    expect(result.path).toBe("sd/reference-to-video")
    expect(result.body).not.toHaveProperty("prompt")
    expect(result.body).not.toHaveProperty("bitrate_mode")
    expect(result.body.audio_urls).toEqual(["https://cdn.example.com/audio-0"])
  })

  it("rejects invalid combinations", () => {
    expect(() => mapSeedance(plane({ start: 1, reference: 1 }), "sd")).toThrow(
      /either frames or references/
    )
    expect(() => mapSeedance(plane({ end: 1 }), "sd")).toThrow(
      /start frame before using an end frame/
    )
    expect(() => mapSeedance(plane({}, {}, "   "), "sd")).toThrow(
      /Enter a prompt or add a reference/
    )
  })
})

describe("mapSeedanceSource", () => {
  it("sends the source video plus extra references", () => {
    const result = mapSeedanceSource(
      plane(
        { source: 1, video: 1, reference: 1, audio: 1 },
        { resolution: "720p", generateAudio: false, duration: 4 }
      ),
      "sd/edit",
      false
    )
    expect(result.path).toBe("sd/edit")
    expect(result.body).toEqual({
      prompt: "A cat",
      resolution: "720p",
      generate_audio: false,
      video_url: "https://cdn.example.com/source-0",
      image_urls: ["https://cdn.example.com/reference-0"],
      video_urls: ["https://cdn.example.com/video-0"],
      audio_urls: ["https://cdn.example.com/audio-0"],
    })
  })

  it("includes duration only when requested", () => {
    const result = mapSeedanceSource(
      plane({}, { duration: 8 }),
      "sd/extend",
      true
    )
    expect(result.body.duration).toBe(8)
    expect(result.body).not.toHaveProperty("video_url")
  })
})
