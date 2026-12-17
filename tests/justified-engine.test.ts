import { describe, expect, it } from "vitest"

import { JustifiedLayoutEngine } from "@/components/studio/gallery/justified-engine"
import type { GalleryItem } from "@/components/studio/gallery/gallery-types"

function item(
  id: string,
  width: number,
  height: number,
  groupId = "today",
  groupLabel = "Today"
): GalleryItem {
  return {
    id,
    runId: id,
    createdAt: 0,
    kind: "image",
    status: "ready",
    src: `https://cdn.example.com/${id}.png`,
    width,
    height,
    prompt: id,
    alt: id,
    modelLabel: "Test",
    settings: {},
    groupId,
    groupLabel,
  }
}

function engine(items: GalleryItem[], config = {}) {
  const next = new JustifiedLayoutEngine()
  next.setItems(items)
  next.setConfig({
    containerWidth: 1000,
    targetRowHeight: 200,
    gap: 10,
    ...config,
  })
  return next
}

describe("JustifiedLayoutEngine", () => {
  it("returns an empty layout until the container has a width", () => {
    const layout = engine([item("a", 1, 1)], { containerWidth: 0 }).compute()
    expect(layout).toEqual({ rows: [], totalHeight: 0, itemCount: 1 })
  })

  it("justifies a full row to exactly the container width", () => {
    const items = Array.from({ length: 6 }, (_, i) => item(`i${i}`, 1, 1))
    const layout = engine(items, { grouped: false }).compute()
    const [first] = layout.rows
    expect(first?.type).toBe("tiles")
    expect(first?.tiles).toHaveLength(5)
    const tiles = first!.tiles!
    const last = tiles.at(-1)!
    expect(last.x + last.width).toBeCloseTo(1000)
    expect(first!.height).toBeCloseTo((1000 - 10 * 4) / 5)
    expect(tiles.every((tile) => tile.height === first!.height)).toBe(true)
  })

  it("keeps the trailing partial row at the target height", () => {
    const items = Array.from({ length: 6 }, (_, i) => item(`i${i}`, 1, 1))
    const layout = engine(items, { grouped: false }).compute()
    const last = layout.rows.at(-1)!
    expect(last.tiles).toHaveLength(1)
    expect(last.height).toBe(200)
    expect(last.tiles![0]!.width).toBe(200)
    expect(layout.totalHeight).toBeCloseTo(192 + 10 + 200)
  })

  it("clamps a lone portrait row to maxRowHeight", () => {
    const layout = engine([item("tall", 1, 10)], {
      grouped: false,
      targetRowHeight: 2000,
      maxRowHeight: 300,
    }).compute()
    expect(layout.rows[0]!.height).toBe(300)
  })

  it("emits a header per dated group when grouping is on", () => {
    const items = [
      item("a", 1, 1, "today", "Today"),
      item("b", 1, 1, "today", "Today"),
      item("c", 1, 1, "yesterday", "Yesterday"),
    ]
    const layout = engine(items, { headerHeight: 40, groupGap: 20 }).compute()
    const headers = layout.rows.filter((row) => row.type === "header")
    expect(headers.map((row) => row.label)).toEqual(["Today", "Yesterday"])
    expect(headers[0]!.y).toBe(0)
    // header (40) + row (200) + group gap (20)
    expect(headers[1]!.y).toBe(260)
    expect(layout.totalHeight).toBe(260 + 40 + 200)
  })

  it("toggling grouping off removes headers", () => {
    const items = [item("a", 1, 1, "x", "X"), item("b", 1, 1, "y", "Y")]
    const layoutEngine = engine(items)
    expect(layoutEngine.compute().rows.some((r) => r.type === "header")).toBe(
      true
    )
    expect(layoutEngine.setConfig({ grouped: false })).toBe(true)
    const layout = layoutEngine.compute()
    expect(layout.rows.every((r) => r.type === "tiles")).toBe(true)
    expect(layout.rows[0]!.tiles).toHaveLength(2)
  })

  it("reports whether a config patch changed anything and caches layouts", () => {
    const layoutEngine = engine([item("a", 1, 1)])
    const first = layoutEngine.getLayout()
    expect(layoutEngine.setConfig({ gap: 10 })).toBe(false)
    expect(layoutEngine.getLayout()).toBe(first)
    expect(layoutEngine.setConfig({ gap: 4 })).toBe(true)
    expect(layoutEngine.getLayout()).not.toBe(first)
    expect(layoutEngine.getConfig().gap).toBe(4)
  })

  it("finds the visible row window with overscan", () => {
    const items = Array.from({ length: 50 }, (_, i) => item(`i${i}`, 1, 1))
    const layoutEngine = engine(items, { grouped: false })
    const { rows } = layoutEngine.compute()
    expect(rows).toHaveLength(10)
    expect(layoutEngine.getWindow(0, 100, 0)).toEqual({
      startRow: 0,
      endRow: 1,
    })
    expect(layoutEngine.getWindow(rows[4]!.y + 5, 10, 0)).toEqual({
      startRow: 4,
      endRow: 5,
    })
    expect(layoutEngine.getWindow(rows[4]!.y, 10, 20).startRow).toBe(3)
    expect(layoutEngine.getWindow(0, 100, 10_000)).toEqual({
      startRow: 0,
      endRow: 10,
    })
    expect(new JustifiedLayoutEngine().getWindow(0, 100, 0)).toEqual({
      startRow: 0,
      endRow: 0,
    })
  })

  it("tracks item geometry and scroll anchors", () => {
    const items = Array.from({ length: 10 }, (_, i) => item(`i${i}`, 1, 1))
    const layoutEngine = engine(items, { grouped: false })
    const rowHeight = (1000 - 40) / 5
    expect(layoutEngine.getItemTop(0)).toBe(0)
    expect(layoutEngine.getItemTop(5)).toBeCloseTo(rowHeight + 10)
    expect(layoutEngine.getItemHeight(5)).toBeCloseTo(rowHeight)
    expect(layoutEngine.getItemTop(99)).toBe(0)
    expect(layoutEngine.getItemHeight(99)).toBe(0)
    const anchor = layoutEngine.findAnchor(rowHeight + 30)
    expect(anchor.index).toBe(9)
    expect(anchor.offset).toBeCloseTo(20)
    expect(new JustifiedLayoutEngine().findAnchor(50)).toEqual({
      index: 0,
      offset: 0,
    })
  })
})
