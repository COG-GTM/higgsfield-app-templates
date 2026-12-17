import { describe, expect, it } from "vitest"

import models, {
  kling34k,
  kling3MotionPro,
  kling3MotionStd,
  kling3Pro,
  kling3Std,
  kling3Turbo,
} from "@/generation/catalog/models/kling-3"
import type { GenerationPlane, MediaRole } from "@/generation/catalog/types"

function plane(
  roles: MediaRole[] = [],
  settings: Record<string, unknown> = {}
): GenerationPlane {
  return {
    model: "kling",
    prompt: { text: "A dancer" },
    media: Object.fromEntries(
      roles.map((role) => [
        role,
        [{ id: role, role, url: `https://cdn.example.com/${role}` }],
      ])
    ),
    settings,
  }
}

describe("kling-3 catalog entries", () => {
  it("exports every Kling 3 variant as video models in picker order", () => {
    expect(models.map((model) => model.id)).toEqual([
      "kling-3-turbo",
      "kling-3-std",
      "kling-3-pro",
      "kling-3-4k",
      "kling-3-motion-std",
      "kling-3-motion-pro",
    ])
    expect(models.every((model) => model.surface === "video")).toBe(true)
    const orders = models.map((model) => model.order ?? 0)
    expect([...orders].sort((a, b) => a - b)).toEqual(orders)
  })

  it("turbo switches between text and image paths", () => {
    const settings = { duration: 5, resolution: "1080p", aspectRatio: "9:16" }
    expect(kling3Turbo.toPlatform!(plane([], settings))).toEqual({
      path: "kling-video/v3.0-turbo/text-to-video",
      body: {
        prompt: "A dancer",
        duration: 5,
        resolution: "1080p",
        aspect_ratio: "9:16",
      },
    })
    expect(kling3Turbo.toPlatform!(plane(["start"], settings))).toEqual({
      path: "kling-video/v3.0-turbo/image-to-video",
      body: {
        prompt: "A dancer",
        duration: 5,
        resolution: "1080p",
        image_url: "https://cdn.example.com/start",
      },
    })
  })

  it.each([
    [kling3Std, "kling-video/v3.0/std"],
    [kling3Pro, "kling-video/v3.0/pro"],
    [kling34k, "kling-video/v3.0/4k"],
  ])("%o maps text and frame planes under its prefix", (model, prefix) => {
    const settings = {
      sound: false,
      duration: 10,
      cfgScale: 0.3,
      multiShots: true,
      aspectRatio: "1:1",
    }
    expect(model.toPlatform!(plane([], settings))).toEqual({
      path: `${prefix}/text-to-video`,
      body: {
        prompt: "A dancer",
        sound: "off",
        duration: 10,
        cfg_scale: 0.3,
        multi_shots: true,
        aspect_ratio: "1:1",
      },
    })
    const framed = model.toPlatform!(
      plane(["start", "end"], { ...settings, sound: true })
    )
    expect(framed.path).toBe(`${prefix}/image-to-video`)
    expect(framed.body).toMatchObject({
      sound: "on",
      image_url: "https://cdn.example.com/start",
      last_image_url: "https://cdn.example.com/end",
    })
    expect(framed.body).not.toHaveProperty("aspect_ratio")
  })

  it("motion control forwards the character image, driving video and sound flag", () => {
    expect(
      kling3MotionStd.toPlatform!(
        plane(["start", "video"], {
          keepOriginalSound: true,
          characterOrientation: "image",
        })
      )
    ).toEqual({
      path: "kling-video/v3/motion-control/std",
      body: {
        prompt: "A dancer",
        image_url: "https://cdn.example.com/start",
        video_url: "https://cdn.example.com/video",
        keep_original_sound: "yes",
        character_orientation: "image",
      },
    })
    const pro = kling3MotionPro.toPlatform!(
      plane([], { keepOriginalSound: false, characterOrientation: "video" })
    )
    expect(pro.path).toBe("kling-video/v3/motion-control/pro")
    expect(pro.body).toEqual({
      prompt: "A dancer",
      keep_original_sound: "no",
      character_orientation: "video",
    })
  })
})
