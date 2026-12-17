// @vitest-environment jsdom
import {
  act,
  fireEvent,
  render,
  renderHook,
  screen,
  waitFor,
  within,
} from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { GalleryTile } from "@/components/studio/gallery/gallery-tile"
import type { GalleryItem } from "@/components/studio/gallery/gallery-types"
import {
  DEFAULT_DENSITY,
  DENSITY_ROW_HEIGHTS,
  useJustifiedGallery,
} from "@/components/studio/gallery/use-justified-gallery"
import {
  GenerationCard,
  CardActions,
} from "@/components/studio/generation-card"
import { GenerationDetailModal } from "@/components/studio/generation-detail"
import { UserGenerations } from "@/components/studio/user-generations"
import { Copy, Download, Share2, Trash2 } from "lucide-react"

function item(id: string, overrides: Partial<GalleryItem> = {}): GalleryItem {
  return {
    id,
    runId: id,
    createdAt: Date.UTC(2026, 0, 2),
    kind: "image",
    status: "ready",
    src: `https://cdn.example.com/${id}.png`,
    width: 1,
    height: 1,
    prompt: `Prompt ${id}`,
    alt: `Alt ${id}`,
    modelLabel: "Flux 2",
    settings: { aspect_ratio: "1:1", seed: null },
    groupId: "all",
    groupLabel: "",
    ...overrides,
  }
}

const rect = { index: 0, item: item("a"), x: 10, width: 200, height: 150 }
const emptyState = {
  images: ["/a.svg", "/b.svg", "/c.svg"] as const,
  title: "No generations yet",
  description: "Generate something",
}

beforeEach(() => {
  Object.defineProperty(navigator, "clipboard", {
    configurable: true,
    value: { writeText: vi.fn(async () => undefined) },
  })
})
afterEach(() => {
  vi.restoreAllMocks()
  Reflect.deleteProperty(navigator, "share")
})

describe("GenerationCard", () => {
  it("renders the ready, generating and failed states", () => {
    const { rerender, container } = render(
      <GenerationCard src="https://cdn/x.png" alt="X" title="Shot" />
    )
    expect(screen.getByRole("img", { name: "X" })).toBeTruthy()
    expect(screen.getByText("Shot")).toBeTruthy()
    rerender(<GenerationCard state="generating" generatingLabel="Rendering" />)
    expect(screen.getByRole("status").textContent).toBe("Rendering")
    expect(container.firstElementChild?.getAttribute("data-state")).toBe(
      "generating"
    )
    rerender(<GenerationCard state="failed" failureLabel="Blocked" />)
    expect(screen.getByRole("status").textContent).toContain(
      "Generation unavailable"
    )
    expect(screen.getByRole("status").textContent).toContain("Blocked")
  })
})

describe("CardActions", () => {
  it("shows up to three inline actions and moves the rest into a menu", async () => {
    const select = vi.fn()
    render(
      <CardActions
        actions={[
          { id: "a", label: "Download", icon: Download, onSelect: select },
          { id: "b", label: "Copy prompt", icon: Copy },
          { id: "c", label: "Share", icon: Share2 },
          {
            id: "d",
            label: "Delete",
            icon: Trash2,
            danger: true,
            onSelect: select,
          },
        ]}
      />
    )
    await userEvent.click(screen.getByRole("button", { name: "Download" }))
    expect(select).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole("button", { name: "Share" })).toBeNull()
    await userEvent.click(screen.getByRole("button", { name: "More actions" }))
    await userEvent.click(
      await screen.findByRole("menuitem", { name: "Delete" })
    )
    expect(select).toHaveBeenCalledTimes(2)
  })

  it("renders nothing without actions", () => {
    const { container } = render(<CardActions actions={[]} />)
    expect(container.innerHTML).toBe("")
  })
})

describe("GenerationDetailModal", () => {
  it("shows the prompt, default metadata rows and copies the prompt", async () => {
    render(
      <GenerationDetailModal
        trigger={<button type="button">Open</button>}
        generation={{
          src: "https://cdn/v.mp4",
          mediaType: "video",
          poster: "https://cdn/p.png",
          prompt: "Neon city",
          model: "Kling",
          createdAt: Date.UTC(2026, 0, 1),
          settings: { aspect_ratio: "16:9", seed: undefined },
        }}
      />
    )
    await userEvent.click(screen.getByRole("button", { name: "Open" }))
    const dialog = await screen.findByRole("dialog")
    expect(within(dialog).getByText("Prompt")).toBeTruthy()
    expect(within(dialog).getAllByText("Neon city")).toHaveLength(2)
    expect(within(dialog).getByText("Kling")).toBeTruthy()
    expect(within(dialog).getByText("Video")).toBeTruthy()
    expect(within(dialog).getByText("aspect ratio")).toBeTruthy()
    expect(within(dialog).queryByText("seed")).toBeNull()
    expect(dialog.querySelector("video")?.getAttribute("poster")).toBe(
      "https://cdn/p.png"
    )
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Copy prompt" })
    )
    expect(navigator.clipboard.writeText).toHaveBeenCalledWith("Neon city")
  })

  it("shares through the Web Share API when available, else copies the link", async () => {
    const share = vi.fn(async () => undefined)
    Object.defineProperty(navigator, "share", {
      configurable: true,
      value: share,
    })
    const { unmount } = render(
      <GenerationDetailModal
        trigger={<button type="button">Open</button>}
        generation={{ src: "https://cdn/i.png", prompt: "Cat" }}
      />
    )
    await userEvent.click(screen.getByRole("button", { name: "Open" }))
    await userEvent.click(await screen.findByRole("button", { name: "Share" }))
    expect(share).toHaveBeenCalledWith({
      text: "Cat",
      url: "https://cdn/i.png",
    })
    unmount()

    Reflect.deleteProperty(navigator, "share")
    render(
      <GenerationDetailModal
        trigger={<button type="button">Open</button>}
        generation={{ src: "https://cdn/j.png" }}
        rows={[{ id: "x", label: "Custom", value: "row" }]}
      />
    )
    await userEvent.click(screen.getByRole("button", { name: "Open" }))
    const dialog = await screen.findByRole("dialog")
    expect(within(dialog).getByText("Custom")).toBeTruthy()
    expect(
      within(dialog).queryByRole("button", { name: "Copy prompt" })
    ).toBeNull()
    await userEvent.click(within(dialog).getByRole("button", { name: "Share" }))
    expect(navigator.clipboard.writeText).toHaveBeenCalledWith(
      "https://cdn/j.png"
    )
  })

  it("downloads the media through a blob link", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(new Blob(["x"], { type: "image/png" }))
    )
    URL.createObjectURL = vi.fn(() => "blob:media")
    URL.revokeObjectURL = vi.fn()
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(() => undefined)
    render(
      <GenerationDetailModal
        trigger={<button type="button">Open</button>}
        generation={{ src: "https://cdn/files/shot.png" }}
      />
    )
    await userEvent.click(screen.getByRole("button", { name: "Open" }))
    await userEvent.click(
      await screen.findByRole("button", { name: /Download/ })
    )
    await waitFor(() => expect(click).toHaveBeenCalled())
    const anchor = click.mock.contexts[0] as HTMLAnchorElement
    expect(anchor.download).toBe("shot.png")
    expect(anchor.href).toBe("blob:media")
  })
})

describe("GalleryTile", () => {
  it("positions the tile and renders generating and failed placeholders", async () => {
    const onDelete = vi.fn()
    const failed = item("f", {
      status: "failed",
      failureLabel: "Blocked by the content filter",
    })
    const { container, rerender } = render(
      <GalleryTile
        item={item("g", { status: "generating" })}
        rect={rect}
        top={40}
        tier="full"
        reducedMotion={false}
      />
    )
    const tile = container.firstElementChild as HTMLElement
    expect(tile.style.left).toBe("10px")
    expect(tile.style.top).toBe("40px")
    expect(tile.style.width).toBe("200px")
    expect(screen.getByRole("status").textContent).toBe("Generating")

    rerender(
      <GalleryTile
        item={failed}
        rect={rect}
        top={0}
        tier="full"
        reducedMotion={false}
        onDelete={onDelete}
      />
    )
    expect(screen.getByText("Blocked by the content filter")).toBeTruthy()
    await userEvent.click(screen.getByRole("button", { name: "Remove" }))
    expect(onDelete).toHaveBeenCalledWith(failed)
  })

  it("renders ready images with copy, share and delete actions", async () => {
    const onDelete = vi.fn()
    const ready = item("r")
    render(
      <GalleryTile
        item={ready}
        rect={rect}
        top={0}
        tier="near"
        reducedMotion={false}
        onDelete={onDelete}
      />
    )
    const img = screen.getByRole("img", { name: "Alt r" })
    expect(img.getAttribute("loading")).toBe("lazy")
    expect(
      screen.getByRole("button", { name: "Open generation: Prompt r" })
    ).toBeTruthy()
    await userEvent.click(screen.getByRole("button", { name: "Copy prompt" }))
    expect(navigator.clipboard.writeText).toHaveBeenCalledWith("Prompt r")
    await userEvent.click(screen.getByRole("button", { name: "More actions" }))
    await userEvent.click(
      await screen.findByRole("menuitem", { name: "Share" })
    )
    expect(navigator.clipboard.writeText).toHaveBeenLastCalledWith(
      "Prompt r\nhttps://cdn.example.com/r.png"
    )
    await userEvent.click(screen.getByRole("button", { name: "More actions" }))
    await userEvent.click(
      await screen.findByRole("menuitem", { name: "Delete" })
    )
    expect(onDelete).toHaveBeenCalledWith(ready)
  })

  it("plays video tiles on hover unless reduced motion is on", () => {
    const video = item("v", {
      kind: "video",
      src: "https://cdn/poster.png",
      videoSrc: "https://cdn/v.mp4",
    })
    const { container, rerender } = render(
      <GalleryTile
        item={video}
        rect={rect}
        top={0}
        tier="full"
        reducedMotion={false}
      />
    )
    const play = window.HTMLMediaElement.prototype.play as ReturnType<
      typeof vi.fn
    >
    play.mockClear()
    const el = container.querySelector("video")!
    expect(el.getAttribute("poster")).toBe("https://cdn/poster.png")
    expect(el.getAttribute("preload")).toBe("none")
    fireEvent.mouseEnter(container.querySelector("[data-state]")!)
    expect(play).toHaveBeenCalledTimes(1)
    fireEvent.loadedData(el)
    expect(el.style.opacity).toBe("1")
    fireEvent.mouseLeave(container.querySelector("[data-state]")!)
    expect(el.style.opacity).toBe("0")

    rerender(
      <GalleryTile item={video} rect={rect} top={0} tier="full" reducedMotion />
    )
    fireEvent.mouseEnter(container.querySelector("[data-state]")!)
    expect(play).toHaveBeenCalledTimes(1)
  })

  it("keeps a posterless video visible as its own still", () => {
    const { container } = render(
      <GalleryTile
        item={item("p", {
          kind: "video",
          src: "",
          videoSrc: "https://cdn/p.mp4",
        })}
        rect={rect}
        top={0}
        tier="full"
        reducedMotion={false}
      />
    )
    const el = container.querySelector("video")!
    expect(el.style.opacity).toBe("1")
    expect(el.getAttribute("preload")).toBe("metadata")
    expect(container.querySelector("img")).toBeNull()
  })
})

describe("useJustifiedGallery", () => {
  it("starts at the default density and lays out once the viewport has a width", () => {
    const items = Array.from({ length: 12 }, (_, i) => item(`i${i}`))
    const { result } = renderHook(() => useJustifiedGallery(items))
    expect(result.current.density).toBe(DEFAULT_DENSITY)
    expect(result.current.itemCount).toBe(12)
    expect(result.current.layout.rows).toEqual([])
    act(() => result.current.setDensity(DENSITY_ROW_HEIGHTS.length - 1))
    expect(result.current.density).toBe(DENSITY_ROW_HEIGHTS.length - 1)
  })
})

describe("UserGenerations", () => {
  function sizeViewport(width: number, height: number) {
    vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(width)
    vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(
      height
    )
  }

  it("shows the empty state without items", () => {
    render(
      <UserGenerations
        items={[]}
        title="All Generations"
        emptyState={emptyState}
      />
    )
    expect(screen.getByText("No generations yet")).toBeTruthy()
    expect(
      screen.getByRole("heading", { name: "All Generations" })
    ).toBeTruthy()
  })

  it("renders visible tiles and asks for more when near the end", async () => {
    sizeViewport(1200, 800)
    const onLoadMore = vi.fn(async () => undefined)
    const items = [
      item("ready"),
      item("busy", { status: "generating" }),
      item("bad", { status: "failed" }),
    ]
    render(
      <UserGenerations
        items={items}
        emptyState={emptyState}
        hasMore
        onLoadMore={onLoadMore}
      />
    )
    expect(await screen.findByRole("img", { name: "Alt ready" })).toBeTruthy()
    expect(screen.getAllByRole("status")).toHaveLength(2)
    await waitFor(() => expect(onLoadMore).toHaveBeenCalledOnce())
  })

  it("shows a loading indicator while the next page loads", () => {
    sizeViewport(1200, 800)
    render(
      <UserGenerations
        items={[item("a")]}
        emptyState={emptyState}
        loadingMore
      />
    )
    expect(screen.getByText("Loading")).toBeTruthy()
  })
})
