// @vitest-environment jsdom
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import type { GenerationPlane } from "@/generation/catalog"
import type { QueuedGeneration } from "@/generation/platform"

const actions = vi.hoisted(() => ({
  hasPlatformCredentials: vi.fn(async () => true),
  submitGeneration: vi.fn<
    (plane: GenerationPlane) => Promise<QueuedGeneration>
  >(async () => ({
    requestId: "req-1",
    status: "queued",
    statusUrl: "",
    cancelUrl: "",
  })),
  cancelGeneration: vi.fn(async () => undefined),
  savePlatformCredentials: vi.fn(async () => undefined),
  clearPlatformCredentials: vi.fn(async () => undefined),
}))
const poll = vi.hoisted(() => ({
  watchRequest: vi.fn(() => new Promise(() => undefined)),
  stopWatching: vi.fn(),
}))

vi.mock("@/generation/actions", () => actions)
vi.mock("@/generation/poll", () => poll)

import { StudioTemplate } from "@/layouts/studio"
import { MODELS, defaultModel } from "@/generation/catalog"
import { useActive } from "@/generation/stores/active"
import { useSettings } from "@/generation/stores/settings"
import { useProjects } from "@/lib/studio/projects"

const firstVideo = defaultModel()!
const firstImage = MODELS.find((model) => model.surface === "image")!

beforeEach(() => {
  vi.clearAllMocks()
  actions.hasPlatformCredentials.mockResolvedValue(true)
  localStorage.clear()
  useActive.setState({ surface: firstVideo.surface, model: firstVideo.id })
  useSettings.setState({ byModel: {} })
  useProjects.setState({ projects: [] })
})

async function renderStudio() {
  render(<StudioTemplate title="Acme Studio" headline="Make product videos" />)
  await waitFor(() => expect(actions.hasPlatformCredentials).toHaveBeenCalled())
}

function promptField() {
  return screen.getByRole("textbox", {
    name: "Describe the scene you imagine...",
  })
}

describe("StudioTemplate", () => {
  it("renders the home view with sidebar, hero, dock and presets", async () => {
    await renderStudio()
    expect(screen.getByText("Acme Studio")).toBeTruthy()
    expect(
      screen.getByRole("heading", { name: "Make product videos" })
    ).toBeTruthy()
    expect(
      screen.getByRole("button", { name: "Home" }).getAttribute("aria-current")
    ).toBe("page")
    expect(screen.getByRole("tab", { name: "Explore" })).toBeTruthy()
    expect(
      screen.getByRole("button", { name: "Use template: Product hero shot" })
    ).toBeTruthy()
    expect(screen.getByRole("button", { name: /^Generate/ })).toHaveProperty(
      "disabled",
      true
    )
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "Manage API key" })
      ).toBeTruthy()
    )
  })

  it("submits a prompt-only generation and switches to the feed", async () => {
    await renderStudio()
    fireEvent.change(promptField(), {
      target: { value: "  A lighthouse at dusk  " },
    })
    const generate = screen.getByRole("button", { name: /^Generate/ })
    await waitFor(() => expect(generate).toHaveProperty("disabled", false))
    await userEvent.click(generate)
    await waitFor(() => expect(actions.submitGeneration).toHaveBeenCalledOnce())
    const [plane] = actions.submitGeneration.mock.calls[0]!
    expect(plane.model).toBe(firstVideo.id)
    expect(plane.prompt.text).toBe("A lighthouse at dusk")
    expect(poll.watchRequest).toHaveBeenCalledWith("req-1", expect.anything())
    expect(
      await screen.findByRole("heading", { name: "All Generations" })
    ).toBeTruthy()
    expect(screen.getByRole("button", { name: "Cancel" })).toBeTruthy()
  })

  it("cancels running generations on the platform", async () => {
    await renderStudio()
    fireEvent.change(promptField(), { target: { value: "Waves" } })
    await userEvent.click(screen.getByRole("button", { name: /^Generate/ }))
    await userEvent.click(await screen.findByRole("button", { name: "Cancel" }))
    await waitFor(() =>
      expect(actions.cancelGeneration).toHaveBeenCalledWith({
        requestIds: ["req-1"],
      })
    )
    await waitFor(() =>
      expect(screen.getByRole("button", { name: /^Generate/ })).toBeTruthy()
    )
  })

  it("opens the key dialog instead of submitting without a saved key", async () => {
    actions.hasPlatformCredentials.mockResolvedValue(false)
    await renderStudio()
    fireEvent.change(promptField(), { target: { value: "Waves" } })
    await userEvent.click(screen.getByRole("button", { name: /^Generate/ }))
    const dialog = await screen.findByRole("dialog")
    expect(
      within(dialog).getByText("Connect API key", { selector: "h2" })
    ).toBeTruthy()
    expect(actions.submitGeneration).not.toHaveBeenCalled()

    await userEvent.type(
      within(dialog).getByLabelText("Higgsfield API key"),
      "id:secret"
    )
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Connect API key" })
    )
    await waitFor(() =>
      expect(actions.savePlatformCredentials).toHaveBeenCalledWith({
        api_key: "id:secret",
      })
    )
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "Manage API key" })
      ).toBeTruthy()
    )
  })

  it("surfaces submit errors in the dock", async () => {
    actions.submitGeneration.mockRejectedValueOnce(
      new Error("Not enough credits")
    )
    await renderStudio()
    fireEvent.change(promptField(), { target: { value: "Waves" } })
    await userEvent.click(screen.getByRole("button", { name: /^Generate/ }))
    expect((await screen.findByRole("alert")).textContent).toBe(
      "Not enough credits"
    )
    expect(
      screen.getByRole("heading", { name: "Make product videos" })
    ).toBeTruthy()
  })

  it("applies a template prompt and switches to its surface", async () => {
    await renderStudio()
    await userEvent.click(
      screen.getByRole("button", { name: "Use template: Editorial still" })
    )
    expect((promptField() as HTMLTextAreaElement).value).toMatch(
      /^Editorial fashion still/
    )
    expect(useActive.getState().model).toBe(firstImage.id)
    expect(
      screen.getByRole("button", { name: "Image" }).getAttribute("aria-pressed")
    ).toBe("true")
  })

  it("switches surface from the mode rail", async () => {
    await renderStudio()
    await userEvent.click(screen.getByRole("button", { name: "Image" }))
    expect(useActive.getState().surface).toBe("image")
    await userEvent.click(screen.getByRole("button", { name: "Video" }))
    expect(useActive.getState().model).toBe(firstVideo.id)
  })

  it("creates, opens, renames and deletes a project", async () => {
    await renderStudio()
    await userEvent.click(screen.getByRole("button", { name: "New project" }))
    const dialog = await screen.findByRole("dialog")
    await userEvent.type(
      within(dialog).getByLabelText("Project name"),
      "Launch"
    )
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Create" })
    )
    expect(await screen.findByRole("heading", { name: "Launch" })).toBeTruthy()
    expect(screen.getByText("No generations in Launch")).toBeTruthy()
    const [project] = useProjects.getState().projects
    expect(project?.name).toBe("Launch")

    await userEvent.click(
      screen.getByRole("button", { name: "Actions for Launch" })
    )
    await userEvent.click(
      await screen.findByRole("menuitem", { name: "Rename" })
    )
    const renameDialog = await screen.findByRole("dialog")
    const nameInput = within(renameDialog).getByLabelText("Project name")
    await userEvent.clear(nameInput)
    await userEvent.type(nameInput, "Launch v2")
    await userEvent.click(
      within(renameDialog).getByRole("button", { name: "Rename" })
    )
    await waitFor(() =>
      expect(useProjects.getState().projects[0]?.name).toBe("Launch v2")
    )
    expect(useProjects.getState().projects[0]?.id).toBe(project!.id)
    expect(
      await screen.findByRole("heading", { name: "Launch v2" })
    ).toBeTruthy()

    await userEvent.click(
      screen.getByRole("button", { name: "Actions for Launch v2" })
    )
    await userEvent.click(
      await screen.findByRole("menuitem", { name: "Delete" })
    )
    const confirm = await screen.findByRole("dialog")
    await userEvent.click(
      within(confirm).getByRole("button", { name: "Delete" })
    )
    await waitFor(() => expect(useProjects.getState().projects).toHaveLength(0))
    expect(
      await screen.findByRole("heading", { name: "All Generations" })
    ).toBeTruthy()
  })

  it("shows projects on the My Projects tab and navigates home", async () => {
    useProjects.getState().create("Holiday")
    await renderStudio()
    await userEvent.click(screen.getByRole("tab", { name: "My Projects" }))
    await userEvent.click(
      await screen.findByRole("button", { name: "Open Holiday" })
    )
    expect(await screen.findByRole("heading", { name: "Holiday" })).toBeTruthy()
    await userEvent.click(screen.getByRole("button", { name: "Home" }))
    expect(
      screen.getByRole("heading", { name: "Make product videos" })
    ).toBeTruthy()
  })

  it("saves setting changes per model", async () => {
    await renderStudio()
    await userEvent.click(screen.getByRole("button", { name: "All settings" }))
    const dialog = await screen.findByRole("dialog")
    expect(
      within(dialog).getByText(`${firstVideo.label} settings`)
    ).toBeTruthy()
    const [toggle] = within(dialog).getAllByRole("switch")
    const before = toggle!.getAttribute("aria-checked") === "true"
    await userEvent.click(toggle!)
    const saved = useSettings.getState().byModel[firstVideo.id] ?? {}
    expect(Object.values(saved)).toEqual([!before])
  })
})
