// @vitest-environment jsdom
import { fireEvent, render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import type { ComponentProps } from "react"
import { describe, expect, it, vi } from "vitest"

import {
  StudioPromptBox,
  headlineSetting,
} from "@/components/studio/studio-prompt-box"
import { getModel } from "@/generation/catalog"
import type { MediaItem, ModelEntry } from "@/generation/catalog"

type Props = ComponentProps<typeof StudioPromptBox>

const seedance = getModel("seedance-2")
const kling = getModel("kling-3-std")
const flux = getModel("flux-2")

function setup(overrides: Partial<Props> = {}) {
  const props: Props = {
    surfaces: ["video", "image"],
    surface: "video",
    onSurfaceChange: vi.fn(),
    models: [seedance, kling],
    model: seedance,
    onModelChange: vi.fn(),
    settings: {},
    onSettingChange: vi.fn(),
    media: [],
    onMediaAdd: vi.fn(),
    onMediaRemove: vi.fn(),
    onMediaRoleChange: vi.fn(),
    library: { items: [], onUpload: vi.fn() },
    prompt: "",
    onPromptChange: vi.fn(),
    onGenerate: vi.fn(),
    onCancel: vi.fn(),
    ...overrides,
  }
  render(<StudioPromptBox {...props} />)
  return props
}

function image(id: string, role: MediaItem["role"] = "reference"): MediaItem {
  return {
    id,
    role,
    url: `https://cdn.example.com/${id}.png`,
    kind: "image",
    name: id,
  }
}

describe("headlineSetting", () => {
  it("prefers an aspect setting, then the first enum, else nothing", () => {
    expect(headlineSetting(seedance)).toBe("aspectRatio")
    const noAspect: ModelEntry = {
      ...flux,
      settings: {
        quality: { type: "enum", values: ["a", "b"], default: "a" },
        steps: { type: "range", min: 1, max: 4, default: 2 },
      },
    }
    expect(headlineSetting(noAspect)).toBe("quality")
    expect(headlineSetting({ ...flux, settings: {} })).toBeUndefined()
  })
})

describe("StudioPromptBox", () => {
  it("switches surfaces from the mode rail", async () => {
    const props = setup()
    const video = screen.getByRole("button", { name: "Video" })
    expect(video.getAttribute("aria-pressed")).toBe("true")
    await userEvent.click(screen.getByRole("button", { name: "Image" }))
    expect(props.onSurfaceChange).toHaveBeenCalledWith("image")
  })

  it("hides the mode rail when only one surface exists", () => {
    setup({ surfaces: ["video"] })
    expect(screen.queryByRole("button", { name: "Image" })).toBeNull()
  })

  it("edits the prompt and generates on Ctrl/Cmd+Enter only when allowed", () => {
    const props = setup({ prompt: "hello" })
    const field = screen.getByRole("textbox")
    fireEvent.change(field, { target: { value: "hello world" } })
    expect(props.onPromptChange).toHaveBeenCalledWith("hello world")
    fireEvent.keyDown(field, { key: "Enter" })
    expect(props.onGenerate).not.toHaveBeenCalled()
    fireEvent.keyDown(field, { key: "Enter", ctrlKey: true })
    expect(props.onGenerate).toHaveBeenCalledOnce()
  })

  it("does not generate from the keyboard while disabled", () => {
    const props = setup({ generateDisabled: true })
    fireEvent.keyDown(screen.getByRole("textbox"), {
      key: "Enter",
      metaKey: true,
    })
    expect(props.onGenerate).not.toHaveBeenCalled()
  })

  it("shows the disabled reason on the generate button", () => {
    setup({ generateDisabled: true, disabledReason: "Enter a prompt", cost: 4 })
    const button = screen.getByRole("button", { name: /Generate/ })
    expect(button).toHaveProperty("disabled", true)
    expect(button.getAttribute("title")).toBe("Enter a prompt")
    expect(button.textContent).toContain("4")
  })

  it("turns Generate into Cancel while running", async () => {
    const props = setup({ generating: true, cost: 4 })
    const cancel = screen.getByRole("button", { name: "Cancel" })
    expect(cancel.textContent).not.toContain("4")
    await userEvent.click(cancel)
    expect(props.onCancel).toHaveBeenCalledOnce()
    expect(props.onGenerate).not.toHaveBeenCalled()
  })

  it("disables the CTA while cancelling", () => {
    setup({ generating: true, canceling: true })
    expect(screen.getByRole("button", { name: "Cancelling…" })).toHaveProperty(
      "disabled",
      true
    )
  })

  it("renders errors as an alert", () => {
    setup({ error: "Blocked by the content filter" })
    expect(screen.getByRole("alert").textContent).toBe(
      "Blocked by the content filter"
    )
  })

  it("shows frame slots for frame models and removes attached frames", async () => {
    const start = image("start", "start")
    const props = setup({ model: kling, models: [kling], media: [start] })
    expect(
      screen.getByRole("button", { name: "Replace start frame" })
    ).toBeTruthy()
    expect(screen.getByRole("button", { name: "Add end frame" })).toBeTruthy()
    expect(screen.queryByRole("button", { name: "Add references" })).toBeNull()
    await userEvent.click(screen.getByRole("button", { name: "Remove start" }))
    expect(props.onMediaRemove).toHaveBeenCalledWith("start")
  })

  it("labels references by kind and clears every attachment", async () => {
    const media: MediaItem[] = [
      image("a"),
      image("b"),
      {
        id: "v",
        role: "video",
        url: "https://cdn.example.com/v.mp4",
        kind: "video",
      },
      {
        id: "s",
        role: "audio",
        url: "https://cdn.example.com/s.wav",
        kind: "audio",
        name: "song",
      },
    ]
    const props = setup({ media })
    const attached = screen.getByLabelText("Attached media")
    expect(within(attached).getByTitle(/^Image 1: a/)).toBeTruthy()
    expect(within(attached).getByTitle(/^Image 2: b/)).toBeTruthy()
    expect(within(attached).getByTitle(/^Video 1:/)).toBeTruthy()
    expect(within(attached).getByText("Audio 1")).toBeTruthy()
    await userEvent.click(
      screen.getByRole("button", { name: "Clear attachments" })
    )
    expect(props.onMediaRemove).toHaveBeenCalledTimes(4)
  })

  it("plays and pauses audio references", async () => {
    setup({
      media: [
        {
          id: "s",
          role: "audio",
          url: "https://cdn.example.com/s.wav",
          kind: "audio",
          name: "song",
        },
      ],
    })
    await userEvent.click(screen.getByRole("button", { name: "Play song" }))
    expect(window.HTMLMediaElement.prototype.play).toHaveBeenCalled()
    fireEvent.play(document.querySelector("audio")!)
    await userEvent.click(screen.getByRole("button", { name: "Pause song" }))
    expect(window.HTMLMediaElement.prototype.pause).toHaveBeenCalled()
    fireEvent.error(document.querySelector("audio")!)
    expect(screen.getByText("Cannot play")).toBeTruthy()
  })

  it("lets an image switch between reference and frame roles", async () => {
    const props = setup({ media: [image("a")] })
    await userEvent.click(screen.getByRole("button", { name: "Role for a" }))
    await userEvent.click(
      await screen.findByRole("menuitem", { name: "Start frame" })
    )
    expect(props.onMediaRoleChange).toHaveBeenCalledWith("a", "start")
  })

  it("disables the reference picker once every reference slot is used", () => {
    const full = Array.from({ length: 8 }, (_, i) => image(`r${i}`))
    setup({ model: flux, models: [flux], surface: "image", media: full })
    expect(
      screen.getByRole("button", { name: "Add references" })
    ).toHaveProperty("disabled", true)
    expect(screen.queryByRole("button", { name: /^Role for/ })).toBeNull()
  })

  it("opens the settings dialog with every model setting", async () => {
    const props = setup({ model: kling, models: [kling] })
    await userEvent.click(screen.getByRole("button", { name: "All settings" }))
    const dialog = await screen.findByRole("dialog")
    expect(within(dialog).getByText("Kling 3.0 Standard settings")).toBeTruthy()
    const [sound, multiShots] = within(dialog).getAllByRole("switch")
    expect(sound!.getAttribute("aria-checked")).toBe("true")
    expect(multiShots!.getAttribute("aria-checked")).toBe("false")
    expect(within(dialog).getByText("Cfg scale")).toBeTruthy()
    await userEvent.click(sound!)
    expect(props.onSettingChange).toHaveBeenCalledWith("sound", false)
  })

  it("shows the current model and headline setting in pills", () => {
    setup({ settings: { aspectRatio: "9:16" } })
    expect(
      screen.getByRole("combobox", { name: "Model" }).textContent
    ).toContain("Seedance")
    expect(
      screen.getByRole("combobox", { name: "Aspect ratio" }).textContent
    ).toContain("9:16")
  })

  it("changes the model from the model picker", async () => {
    const props = setup()
    await userEvent.click(screen.getByRole("combobox", { name: "Model" }))
    await userEvent.click(
      await screen.findByRole("option", { name: kling.label })
    )
    expect(props.onModelChange).toHaveBeenCalledWith(kling.id)
  })
})
