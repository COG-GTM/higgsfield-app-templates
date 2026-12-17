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

import type { GalleryItem } from "@/components/studio/gallery/gallery-types"
import { MyProjects } from "@/components/studio/my-projects"
import { ProjectActions } from "@/components/studio/project-dialogs"
import { StudioSidebar } from "@/components/studio/sidebar"
import {
  ExamplePresets,
  TEMPLATES,
  TemplateCard,
} from "@/components/studio/template-picker"

const projects = [
  {
    id: "p1",
    name: "launch",
    generationCount: 1200,
    cover: "https://cdn/cover.png",
  },
  { id: "p2", name: "Archive", generationCount: 0 },
]

function generation(
  id: string,
  projectId?: string,
  status: GalleryItem["status"] = "ready"
): GalleryItem {
  return {
    id,
    runId: id,
    ...(projectId ? { projectId } : {}),
    createdAt: 0,
    kind: "image",
    status,
    src: `https://cdn/${id}.png`,
    width: 1,
    height: 1,
    prompt: id,
    alt: id,
    modelLabel: "Flux",
    settings: {},
    groupId: "all",
    groupLabel: "",
  }
}

type SidebarProps = ComponentProps<typeof StudioSidebar>

function sidebar(overrides: Partial<SidebarProps> = {}) {
  const props: SidebarProps = {
    title: "acme",
    view: { kind: "home" },
    onViewChange: vi.fn(),
    projects,
    onCreateProject: vi.fn(),
    onRenameProject: vi.fn(),
    onDeleteProject: vi.fn(),
    collapsed: false,
    onCollapsedChange: vi.fn(),
    keyConfigured: false,
    onOpenKey: vi.fn(),
    ...overrides,
  }
  render(<StudioSidebar {...props} />)
  return props
}

describe("StudioSidebar", () => {
  it("navigates between home, all generations and projects", async () => {
    const props = sidebar({ view: { kind: "project", projectId: "p2" } })
    expect(screen.getByText("acme")).toBeTruthy()
    expect(screen.getAllByText("A")).toHaveLength(2)
    expect(
      screen
        .getByRole("button", { name: "Archive" })
        .getAttribute("aria-current")
    ).toBe("page")
    expect(screen.getByText("1,200")).toBeTruthy()
    await userEvent.click(screen.getByRole("button", { name: "Home" }))
    await userEvent.click(
      screen.getByRole("button", { name: "All Generations" })
    )
    await userEvent.click(screen.getByRole("button", { name: "launch" }))
    expect(props.onViewChange).toHaveBeenNthCalledWith(1, { kind: "home" })
    expect(props.onViewChange).toHaveBeenNthCalledWith(2, { kind: "all" })
    expect(props.onViewChange).toHaveBeenNthCalledWith(3, {
      kind: "project",
      projectId: "p1",
    })
  })

  it("reflects key status and collapses", async () => {
    const props = sidebar({ keyConfigured: true })
    await userEvent.click(
      screen.getByRole("button", { name: "Manage API key" })
    )
    expect(props.onOpenKey).toHaveBeenCalledOnce()
    await userEvent.click(
      screen.getByRole("button", { name: "Collapse sidebar" })
    )
    expect(props.onCollapsedChange).toHaveBeenCalledWith(true)
  })

  it("renders the collapsed rail without labels", () => {
    sidebar({ collapsed: true, projects: [], keyConfigured: false })
    expect(screen.getByRole("button", { name: "Expand sidebar" })).toBeTruthy()
    expect(screen.queryByText("Projects")).toBeNull()
    expect(screen.queryByText("No projects yet.")).toBeNull()
    expect(screen.getByRole("button", { name: "Connect API key" })).toBeTruthy()
  })

  it("shows an empty project list hint", () => {
    sidebar({ projects: [] })
    expect(screen.getByText("No projects yet.")).toBeTruthy()
  })

  it("creates a trimmed project name from the new project dialog", async () => {
    const props = sidebar()
    await userEvent.click(screen.getByRole("button", { name: "New project" }))
    const dialog = await screen.findByRole("dialog")
    const create = within(dialog).getByRole("button", { name: "Create" })
    expect(create).toHaveProperty("disabled", true)
    await userEvent.type(
      within(dialog).getByLabelText("Project name"),
      "  Spring  "
    )
    await userEvent.click(create)
    expect(props.onCreateProject).toHaveBeenCalledWith("Spring")
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
  })
})

describe("ProjectActions", () => {
  it("renames a project", async () => {
    const onRename = vi.fn()
    render(
      <ProjectActions
        projectName="Launch"
        onRename={onRename}
        onDelete={vi.fn()}
      />
    )
    await userEvent.click(
      screen.getByRole("button", { name: "Actions for Launch" })
    )
    await userEvent.click(
      await screen.findByRole("menuitem", { name: "Rename" })
    )
    const dialog = await screen.findByRole("dialog")
    const input = within(dialog).getByLabelText(
      "Project name"
    ) as HTMLInputElement
    expect(input.value).toBe("Launch")
    await userEvent.clear(input)
    await userEvent.type(input, "Launch 2")
    fireEvent.submit(input.form!)
    await waitFor(() => expect(onRename).toHaveBeenCalledWith("Launch 2"))
  })

  it("confirms before deleting and can be cancelled", async () => {
    const onDelete = vi.fn()
    render(
      <ProjectActions
        projectName="Launch"
        onRename={vi.fn()}
        onDelete={onDelete}
      />
    )
    await userEvent.click(
      screen.getByRole("button", { name: "Actions for Launch" })
    )
    await userEvent.click(
      await screen.findByRole("menuitem", { name: "Delete" })
    )
    let dialog = await screen.findByRole("dialog")
    expect(within(dialog).getByText("Delete “Launch”?")).toBeTruthy()
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Cancel" })
    )
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
    expect(onDelete).not.toHaveBeenCalled()

    await userEvent.click(
      screen.getByRole("button", { name: "Actions for Launch" })
    )
    await userEvent.click(
      await screen.findByRole("menuitem", { name: "Delete" })
    )
    dialog = await screen.findByRole("dialog")
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Delete" })
    )
    expect(onDelete).toHaveBeenCalledOnce()
  })
})

describe("MyProjects", () => {
  it("summarises all generations and each project with previews", async () => {
    const onOpenAll = vi.fn()
    const onOpenProject = vi.fn()
    const generations = [
      generation("a", "p1"),
      generation("b", "p1"),
      generation("c"),
      generation("busy", "p1", "generating"),
    ]
    const { container } = render(
      <MyProjects
        projects={projects}
        generations={generations}
        onCreateProject={vi.fn()}
        onOpenAllGenerations={onOpenAll}
        onOpenProject={onOpenProject}
      />
    )
    expect(screen.getByText("4 generations")).toBeTruthy()
    expect(screen.getByText(/1,200 generations\s+•\s+Private/)).toBeTruthy()
    const launch = screen
      .getByRole("heading", { name: "launch" })
      .closest("article")!
    expect(
      Array.from(launch.querySelectorAll("img")).map((img) =>
        img.getAttribute("src")
      )
    ).toEqual(["https://cdn/a.png", "https://cdn/b.png"])
    const archive = screen
      .getByRole("heading", { name: "Archive" })
      .closest("article")!
    expect(archive.querySelectorAll("img")).toHaveLength(0)
    expect(container.querySelectorAll("article")).toHaveLength(3)

    await userEvent.click(
      screen.getByRole("button", { name: "Open All Generations" })
    )
    expect(onOpenAll).toHaveBeenCalledOnce()
    await userEvent.click(screen.getByRole("button", { name: "Open Archive" }))
    expect(onOpenProject).toHaveBeenCalledWith(projects[1])
  })

  it("falls back to the project cover when it has no ready generations", () => {
    render(
      <MyProjects
        projects={[projects[0]!]}
        generations={[]}
        onCreateProject={vi.fn()}
        onOpenAllGenerations={vi.fn()}
        onOpenProject={vi.fn()}
      />
    )
    const launch = screen
      .getByRole("heading", { name: "launch" })
      .closest("article")!
    expect(launch.querySelector("img")?.getAttribute("src")).toBe(
      "https://cdn/cover.png"
    )
  })
})

describe("templates", () => {
  it("ships at least two presets with prompts", () => {
    expect(TEMPLATES.length).toBeGreaterThanOrEqual(2)
    expect(TEMPLATES.every((template) => template.prompt.length > 0)).toBe(true)
  })

  it("applies a template by click, Try button or keyboard", async () => {
    const onUse = vi.fn()
    render(
      <ExamplePresets
        items={TEMPLATES.slice(0, 2)}
        onUse={onUse}
        tryLabel="Use"
      />
    )
    const card = screen.getByRole("button", {
      name: `Use template: ${TEMPLATES[0]!.title}`,
    })
    await userEvent.click(card)
    await userEvent.click(within(card).getByRole("button", { name: "Use" }))
    fireEvent.keyDown(card, { key: "Enter" })
    fireEvent.keyDown(card, { key: " " })
    fireEvent.keyDown(card, { key: "a" })
    expect(onUse).toHaveBeenCalledTimes(4)
    expect(onUse).toHaveBeenCalledWith(TEMPLATES[0])
  })

  it("ignores keys pressed on the nested Try button", () => {
    const onTry = vi.fn()
    render(<TemplateCard template={TEMPLATES[0]!} onTry={onTry} />)
    fireEvent.keyDown(screen.getByRole("button", { name: "Try" }), {
      key: "Enter",
    })
    expect(onTry).not.toHaveBeenCalled()
  })

  it("renders all three shots in the triptych variant", () => {
    render(
      <TemplateCard
        template={TEMPLATES[1]!}
        onTry={vi.fn()}
        variant="triptych"
      />
    )
    expect(screen.getAllByRole("img", { name: /shot \d/ })).toHaveLength(3)
  })
})
