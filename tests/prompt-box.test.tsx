// @vitest-environment jsdom
import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import { PromptBox } from "@/components/studio/prompt-box"

describe("PromptBox", () => {
  it("lifts the mode rail out of the dock and wraps the rest in the dock surface", () => {
    const { container } = render(
      <PromptBox.Root surface="glass" className="custom">
        <PromptBox.Body>
          <PromptBox.Field placeholder="Describe" />
        </PromptBox.Body>
        <PromptBox.ModeRail>
          <PromptBox.Mode active>Image</PromptBox.Mode>
        </PromptBox.ModeRail>
      </PromptBox.Root>
    )
    const root = container.firstElementChild!
    expect(root).toHaveProperty(
      "className",
      "q-prompt-box q-prompt-box-glass custom"
    )
    expect(root.children[0]!.className).toContain("q-prompt-box-mode-rail")
    expect(root.children[1]!.className).toBe("q-prompt-box-dock")
    expect(
      root.querySelector(
        ".q-prompt-box-dock-surface .q-prompt-box-surface textarea"
      )
    ).not.toBeNull()
  })

  it("omits the dock when only the mode rail is composed", () => {
    const { container } = render(
      <PromptBox.Root>
        <PromptBox.ModeRail />
      </PromptBox.Root>
    )
    expect(container.querySelector(".q-prompt-box-dock")).toBeNull()
  })

  it("unmounts hidden parts", () => {
    const { container } = render(
      <PromptBox.Root>
        <PromptBox.ModeRail hidden />
        <PromptBox.Actions>
          <PromptBox.Mode hidden>Gone</PromptBox.Mode>
          <PromptBox.Pill hidden>Gone</PromptBox.Pill>
        </PromptBox.Actions>
        <PromptBox.Uploads hidden />
        <PromptBox.Upload hidden label="Gone" />
      </PromptBox.Root>
    )
    expect(screen.queryByText("Gone")).toBeNull()
    expect(container.querySelector(".q-prompt-box-mode-rail")).toBeNull()
    expect(container.querySelector(".q-prompt-box-uploads")).toBeNull()
  })

  it("renders modes as pressed buttons and forwards clicks", async () => {
    const onClick = vi.fn()
    render(
      <PromptBox.ModeRail>
        <PromptBox.Mode active start={<svg data-testid="icon" />}>
          Video
        </PromptBox.Mode>
        <PromptBox.Mode onClick={onClick}>Image</PromptBox.Mode>
      </PromptBox.ModeRail>
    )
    const video = screen.getByRole("button", { name: "Video" })
    expect(video.getAttribute("aria-pressed")).toBe("true")
    expect(video.getAttribute("type")).toBe("button")
    expect(video.className).toContain("q-prompt-box-mode-active")
    expect(screen.getByTestId("icon").parentElement?.className).toBe(
      "q-prompt-box-mode-icon"
    )
    const image = screen.getByRole("button", { name: "Image" })
    expect(image.hasAttribute("aria-pressed")).toBe(false)
    await userEvent.click(image)
    expect(onClick).toHaveBeenCalledOnce()
  })

  it("renders pills with start/end slots, icon-only and custom hosts", () => {
    render(
      <PromptBox.Actions>
        <PromptBox.Pill start={<i>s</i>} end={<i>e</i>}>
          16:9
        </PromptBox.Pill>
        <PromptBox.Pill iconOnly aria-label="Settings" start={<i>gear</i>} />
        <PromptBox.Pill render={<a href="#x" />}>Link pill</PromptBox.Pill>
      </PromptBox.Actions>
    )
    const pill = screen.getByRole("button", { name: /16:9/ })
    expect(pill.querySelector(".q-prompt-box-pill-start")?.textContent).toBe(
      "s"
    )
    expect(pill.querySelector(".q-prompt-box-pill-end")?.textContent).toBe("e")
    expect(
      screen.getByRole("button", { name: "Settings" }).className
    ).toContain("q-prompt-box-pill-icon-only")
    const link = screen.getByRole("link", { name: "Link pill" })
    expect(link.hasAttribute("type")).toBe(false)
  })

  it("renders the field as a single-row textarea by default", () => {
    render(<PromptBox.Field aria-label="Prompt" />)
    const field = screen.getByRole("textbox", { name: "Prompt" })
    expect(field.getAttribute("rows")).toBe("1")
    expect(field.className).toBe("q-prompt-box-field")
  })

  it("renders upload tiles for empty, image, video and audio media", () => {
    const { container } = render(
      <PromptBox.Uploads>
        <PromptBox.Upload label="Empty" />
        <PromptBox.Upload
          label="Image"
          src="https://cdn/i.png"
          alt="Ref image"
        />
        <PromptBox.Upload
          label="Video"
          src="https://cdn/v.mp4"
          mediaType="video"
        />
        <PromptBox.Upload
          label="Audio"
          src="https://cdn/a.wav"
          mediaType="audio"
        />
        <PromptBox.Upload label="Custom" add={<b>swap</b>} />
      </PromptBox.Uploads>
    )
    const empty = screen.getByRole("button", { name: "Empty" })
    expect(empty.className).not.toContain("q-prompt-box-upload-filled")
    expect(empty.querySelector("svg")).not.toBeNull()
    expect(
      screen.getByRole("img", { name: "Ref image" }).getAttribute("src")
    ).toBe("https://cdn/i.png")
    expect(container.querySelector("video")?.getAttribute("src")).toBe(
      "https://cdn/v.mp4"
    )
    expect(screen.getByRole("img", { name: "Audio reference" })).toBeTruthy()
    expect(screen.getByText("swap")).toBeTruthy()
  })

  it("renders the generate CTA with optional cost metadata", async () => {
    const onClick = vi.fn()
    const { rerender } = render(<PromptBox.Generate onClick={onClick} />)
    const button = screen.getByRole("button", { name: "Generate" })
    expect(button.querySelector(".q-prompt-box-generate-meta")).toBeNull()
    await userEvent.click(button)
    expect(onClick).toHaveBeenCalledOnce()

    rerender(
      <PromptBox.Generate cost={3} oldCost={12}>
        Create
      </PromptBox.Generate>
    )
    const priced = screen.getByRole("button", { name: /Create/ })
    expect(
      priced.querySelector(".q-prompt-box-generate-cost")?.textContent
    ).toBe("3")
    expect(
      priced.querySelector(".q-prompt-box-generate-old")?.textContent
    ).toBe("12")
  })
})
