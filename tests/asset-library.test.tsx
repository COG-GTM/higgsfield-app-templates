// @vitest-environment jsdom
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import type { ComponentProps } from "react"
import { describe, expect, it, vi } from "vitest"

import { AssetLibraryModal } from "@/components/studio/asset-library"
import type { AssetLibraryItem } from "@/lib/studio/uploads"

const items: AssetLibraryItem[] = [
  {
    id: "u1",
    src: "https://cdn/u1.png",
    kind: "image",
    name: "Beach upload",
    source: "upload",
    createdAt: 1,
  },
  {
    id: "u2",
    src: "https://cdn/u2.mp4",
    kind: "video",
    name: "Clip upload",
    source: "upload",
    createdAt: 2,
  },
  {
    id: "u3",
    src: "https://cdn/u3.wav",
    kind: "audio",
    name: "Song upload",
    source: "upload",
    createdAt: 3,
  },
  {
    id: "g1",
    src: "https://cdn/g1.png",
    kind: "image",
    name: "Forest render",
    source: "generation",
    createdAt: 4,
  },
]

type Props = ComponentProps<typeof AssetLibraryModal>

function open(
  props:
    | (Partial<Props> & Pick<Props, "onSelect">)
    | (Partial<Props> & Pick<Props, "onSelectMany">)
) {
  const merged = {
    trigger: <button type="button">Open library</button>,
    items,
    onUpload: vi.fn(),
    ...props,
  } as Props
  render(<AssetLibraryModal {...merged} />)
  return userEvent.click(screen.getByRole("button", { name: "Open library" }))
}

function png(name = "ref.png", type = "image/png") {
  return new File(["bytes"], name, { type })
}

describe("AssetLibraryModal", () => {
  it("lists uploads first and filters by tab and search", async () => {
    await open({ onSelect: vi.fn() })
    const dialog = await screen.findByRole("dialog")
    expect(within(dialog).getByText("3 elements")).toBeTruthy()
    expect(
      within(dialog).getByRole("button", { name: "Use Beach upload" })
    ).toBeTruthy()
    expect(
      within(dialog).queryByRole("button", { name: "Use Forest render" })
    ).toBeNull()

    await userEvent.click(within(dialog).getByRole("tab", { name: "Images" }))
    expect(within(dialog).getByText("2 elements")).toBeTruthy()
    expect(within(dialog).queryByRole("button", { name: "Upload" })).toBeNull()

    await userEvent.type(
      within(dialog).getByRole("textbox", { name: "Search assets" }),
      "forest"
    )
    expect(within(dialog).getByText("1 element")).toBeTruthy()
    expect(
      within(dialog).getByRole("button", { name: "Use Forest render" })
    ).toBeTruthy()
  })

  it("restricts tabs and items to the accepted kinds and excluded urls", async () => {
    await open({
      onSelect: vi.fn(),
      accept: ["image"],
      excludeIds: ["https://cdn/u1.png"],
    })
    const dialog = await screen.findByRole("dialog")
    expect(within(dialog).queryByRole("tab", { name: "Videos" })).toBeNull()
    expect(within(dialog).getByText("No elements yet")).toBeTruthy()
    await userEvent.click(within(dialog).getByRole("tab", { name: "Images" }))
    expect(
      within(dialog).getByRole("button", { name: "Use Forest render" })
    ).toBeTruthy()
    expect(
      within(dialog).queryByRole("button", { name: "Use Beach upload" })
    ).toBeNull()
  })

  it("commits a single selection immediately and closes", async () => {
    const onSelect = vi.fn()
    await open({ onSelect })
    await userEvent.click(
      await screen.findByRole("button", { name: "Use Beach upload" })
    )
    expect(onSelect).toHaveBeenCalledWith(expect.objectContaining({ id: "u1" }))
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
  })

  it("keeps the dialog open with an error when the selection is rejected", async () => {
    const onSelect = vi.fn(() => {
      throw new Error("End frame needs a start frame")
    })
    await open({ onSelect })
    await userEvent.click(
      await screen.findByRole("button", { name: "Use Beach upload" })
    )
    expect(screen.getByRole("alert").textContent).toBe(
      "End frame needs a start frame"
    )
    expect(screen.getByRole("dialog")).toBeTruthy()
  })

  it("collects multiple selections within per-kind limits", async () => {
    const onSelectMany = vi.fn()
    await open({
      onSelectMany,
      maxSelections: 3,
      kindLimits: { image: 1, video: 1, audio: 1 },
    })
    const dialog = await screen.findByRole("dialog")
    expect(within(dialog).getByText("Choose references")).toBeTruthy()
    const beach = within(dialog).getByRole("button", {
      name: "Select Beach upload",
    })
    await userEvent.click(beach)
    expect(beach.getAttribute("aria-pressed")).toBe("true")
    expect(within(dialog).getByText("1 selected")).toBeTruthy()
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Select Clip upload" })
    )
    await userEvent.click(beach)
    expect(beach.getAttribute("aria-pressed")).toBe("false")
    await userEvent.click(beach)
    await userEvent.click(within(dialog).getByRole("button", { name: "Add 2" }))
    expect(onSelectMany).toHaveBeenCalledWith([
      expect.objectContaining({ id: "u2" }),
      expect.objectContaining({ id: "u1" }),
    ])
  })

  it("disables items past the kind limit and clears the selection", async () => {
    const onSelectMany = vi.fn()
    await open({ onSelectMany, maxSelections: 1 })
    const dialog = await screen.findByRole("dialog")
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Select Beach upload" })
    )
    expect(
      within(dialog).getByRole("button", { name: "Select Clip upload" })
    ).toHaveProperty("disabled", true)
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Clear selection" })
    )
    expect(
      within(dialog).getByRole("button", { name: "Add references" })
    ).toHaveProperty("disabled", true)
  })

  it("caps each kind independently before the total limit is reached", async () => {
    await open({
      onSelectMany: vi.fn(),
      items: [
        ...items,
        {
          id: "u4",
          src: "https://cdn/u4.png",
          kind: "image",
          name: "Dune upload",
          source: "upload",
          createdAt: 5,
        },
      ],
      maxSelections: 3,
      kindLimits: { image: 1, video: 2, audio: 1 },
    })
    const dialog = await screen.findByRole("dialog")
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Select Beach upload" })
    )
    expect(
      within(dialog).getByRole("button", { name: "Select Dune upload" })
    ).toHaveProperty("disabled", true)
    const clip = within(dialog).getByRole("button", {
      name: "Select Clip upload",
    })
    expect(clip).toHaveProperty("disabled", false)
    await userEvent.click(clip)
    expect(within(dialog).getByText("2 selected")).toBeTruthy()
  })

  it("uploads a picked file and commits it in single mode", async () => {
    const uploaded = {
      id: "new",
      src: "https://cdn/new.png",
      kind: "image" as const,
    }
    const onUpload = vi.fn(async () => uploaded)
    const onSelect = vi.fn()
    await open({ onSelect, onUpload })
    const dialog = await screen.findByRole("dialog")
    const input = dialog.querySelector<HTMLInputElement>('input[type="file"]')!
    expect(input.accept).toContain("image/png")
    expect(input.multiple).toBe(false)
    await userEvent.upload(input, png())
    await waitFor(() => expect(onSelect).toHaveBeenCalledWith(uploaded))
    expect(onUpload).toHaveBeenCalledOnce()
  })

  it("adds uploads to the selection in multi mode", async () => {
    const onUpload = vi.fn(async (file: File) => ({
      id: file.name,
      src: `https://cdn/${file.name}`,
      kind: "image" as const,
      name: file.name,
    }))
    await open({ onSelectMany: vi.fn(), onUpload, maxSelections: 3 })
    const dialog = await screen.findByRole("dialog")
    const input = dialog.querySelector<HTMLInputElement>('input[type="file"]')!
    await userEvent.upload(input, [png("a.png"), png("b.png")])
    await waitFor(() =>
      expect(within(dialog).getByText("2 selected")).toBeTruthy()
    )
  })

  it("rejects files of the wrong kind or over the limit before uploading", async () => {
    const onUpload = vi.fn()
    await open({
      onSelectMany: vi.fn(),
      onUpload,
      accept: ["image"],
      maxSelections: 1,
    })
    const dialog = await screen.findByRole("dialog")
    const input = dialog.querySelector<HTMLInputElement>('input[type="file"]')!
    fireEvent.change(input, {
      target: { files: [png("clip.mp4", "video/mp4")] },
    })
    expect((await within(dialog).findByRole("alert")).textContent).toBe(
      "Only image files can be used here."
    )
    fireEvent.change(input, { target: { files: [png("a.png"), png("b.png")] } })
    await waitFor(() =>
      expect(within(dialog).getByRole("alert").textContent).toBe(
        "Choose up to 1 more files for this input."
      )
    )
    expect(onUpload).not.toHaveBeenCalled()
  })

  it("enforces per-kind limits for uploads", async () => {
    await open({
      onSelectMany: vi.fn(),
      maxSelections: 3,
      kindLimits: { image: 1 },
    })
    const dialog = await screen.findByRole("dialog")
    const input = dialog.querySelector<HTMLInputElement>('input[type="file"]')!
    fireEvent.change(input, { target: { files: [png("a.png"), png("b.png")] } })
    expect((await within(dialog).findByRole("alert")).textContent).toBe(
      "You can add 1 more image files."
    )
  })

  it("surfaces upload failures", async () => {
    const onUpload = vi.fn(async () => {
      throw new Error("Reference upload failed (403)")
    })
    await open({ onSelect: vi.fn(), onUpload })
    const dialog = await screen.findByRole("dialog")
    await userEvent.upload(
      dialog.querySelector<HTMLInputElement>('input[type="file"]')!,
      png()
    )
    expect((await within(dialog).findByRole("alert")).textContent).toBe(
      "Reference upload failed (403)"
    )
  })

  it("uploads dropped files on the uploads tab", async () => {
    const onUpload = vi.fn(async () => ({
      id: "d",
      src: "https://cdn/d.png",
      kind: "image" as const,
    }))
    const onSelect = vi.fn()
    render(
      <AssetLibraryModal
        defaultOpen
        trigger={<button type="button">Open library</button>}
        items={[]}
        onUpload={onUpload}
        onSelect={onSelect}
      />
    )
    const dialog = await screen.findByRole("dialog")
    const zone = within(dialog).getByRole("button", {
      name: "Upload media",
    }).parentElement!
    fireEvent.dragOver(zone)
    fireEvent.drop(zone, { dataTransfer: { files: [png()] } })
    await waitFor(() =>
      expect(onSelect).toHaveBeenCalledWith(
        expect.objectContaining({ id: "d" })
      )
    )
  })
})
