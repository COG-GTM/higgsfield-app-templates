// @vitest-environment jsdom
import { render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { useState } from "react"
import { describe, expect, it, vi } from "vitest"

import {
  Dialog,
  DialogBody,
  DialogClose,
  DialogCloseButton,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectGroupLabel,
  SelectItem,
  SelectItemIndicator,
  SelectItemText,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"

describe("Dialog", () => {
  it("opens from its trigger, lifts the description under the header and closes", async () => {
    render(
      <Dialog>
        <DialogTrigger render={<button type="button">Open</button>} />
        <DialogContent size="lg">
          <DialogHeader>
            <DialogTitle>New element</DialogTitle>
            <DialogDescription>Helper text</DialogDescription>
          </DialogHeader>
          <DialogBody>Body</DialogBody>
          <DialogFooter caption="2 selected" full>
            <DialogClose render={<button type="button">Done</button>} />
          </DialogFooter>
        </DialogContent>
      </Dialog>
    )
    await userEvent.click(screen.getByRole("button", { name: "Open" }))
    const dialog = await screen.findByRole("dialog")
    expect(dialog.className).toContain("q-modal-size-lg")
    expect(
      within(dialog).getByRole("heading", { name: "New element" })
    ).toBeTruthy()
    expect(within(dialog).getByText("Helper text").className).toContain(
      "q-modal-description"
    )
    expect(within(dialog).getByText("2 selected").className).toBe(
      "q-modal-caption"
    )
    expect(within(dialog).getByRole("button", { name: "Close" })).toBeTruthy()
    await userEvent.click(within(dialog).getByRole("button", { name: "Done" }))
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
  })

  it("closes from the round close button", async () => {
    const onOpenChange = vi.fn()
    render(
      <Dialog defaultOpen onOpenChange={onOpenChange}>
        <DialogContent>
          <DialogTitle>Title</DialogTitle>
          <DialogCloseButton />
        </DialogContent>
      </Dialog>
    )
    const dialog = await screen.findByRole("dialog")
    expect(dialog.className).toContain("q-modal-size-md")
    await userEvent.click(within(dialog).getByRole("button", { name: "Close" }))
    expect(onOpenChange).toHaveBeenCalledWith(false, expect.anything())
  })
})

function MenuHarness({ onPick }: { onPick: (value: string) => void }) {
  const [checked, setChecked] = useState(false)
  const [sort, setSort] = useState("new")
  return (
    <DropdownMenu>
      <DropdownMenuTrigger>Menu</DropdownMenuTrigger>
      <DropdownMenuContent>
        <DropdownMenuGroup>
          <DropdownMenuLabel inset>Actions</DropdownMenuLabel>
          <DropdownMenuItem onClick={() => onPick("edit")}>
            Edit <DropdownMenuShortcut>⌘E</DropdownMenuShortcut>
          </DropdownMenuItem>
          <DropdownMenuItem
            variant="destructive"
            inset
            onClick={() => onPick("delete")}
          >
            Delete
          </DropdownMenuItem>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuCheckboxItem
          checked={checked}
          onCheckedChange={setChecked}
        >
          Show grid
        </DropdownMenuCheckboxItem>
        <DropdownMenuRadioGroup
          value={sort}
          onValueChange={(value) => setSort(String(value))}
        >
          <DropdownMenuRadioItem value="new">Newest</DropdownMenuRadioItem>
          <DropdownMenuRadioItem value="old">Oldest</DropdownMenuRadioItem>
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

describe("DropdownMenu", () => {
  it("renders labelled items with variants and shortcuts", async () => {
    const onPick = vi.fn()
    render(<MenuHarness onPick={onPick} />)
    await userEvent.click(screen.getByRole("button", { name: "Menu" }))
    const menu = await screen.findByRole("menu")
    expect(within(menu).getByText("Actions").getAttribute("data-inset")).toBe(
      "true"
    )
    expect(within(menu).getByText("⌘E")).toBeTruthy()
    expect(within(menu).getByRole("separator")).toBeTruthy()
    const remove = within(menu).getByRole("menuitem", { name: "Delete" })
    expect(remove.getAttribute("data-variant")).toBe("destructive")
    expect(remove.className).toContain("q-menu-item-danger")
    await userEvent.click(within(menu).getByRole("menuitem", { name: /Edit/ }))
    expect(onPick).toHaveBeenCalledWith("edit")
  })

  it("toggles checkbox items and switches radio items", async () => {
    render(<MenuHarness onPick={vi.fn()} />)
    await userEvent.click(screen.getByRole("button", { name: "Menu" }))
    const checkbox = await screen.findByRole("menuitemcheckbox", {
      name: "Show grid",
    })
    expect(checkbox.getAttribute("aria-checked")).toBe("false")
    await userEvent.click(checkbox)
    await waitFor(() =>
      expect(checkbox.getAttribute("aria-checked")).toBe("true")
    )
    const newest = screen.getByRole("menuitemradio", { name: "Newest" })
    const oldest = screen.getByRole("menuitemradio", { name: "Oldest" })
    expect(newest.getAttribute("aria-checked")).toBe("true")
    await userEvent.click(oldest)
    await waitFor(() =>
      expect(oldest.getAttribute("aria-checked")).toBe("true")
    )
    expect(newest.getAttribute("aria-checked")).toBe("false")
  })
})

describe("Select", () => {
  it("shows the selected value and reports a new choice", async () => {
    const onValueChange = vi.fn()
    render(
      <Select defaultValue="16:9" onValueChange={onValueChange}>
        <SelectTrigger size="sm" aria-label="Aspect ratio">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectGroup>
            <SelectGroupLabel>Landscape</SelectGroupLabel>
            <SelectItem value="16:9">16:9</SelectItem>
          </SelectGroup>
          <SelectSeparator />
          <SelectItem value="9:16">
            <SelectItemText>9:16</SelectItemText>
            <SelectItemIndicator />
          </SelectItem>
        </SelectContent>
      </Select>
    )
    const trigger = screen.getByRole("combobox", { name: "Aspect ratio" })
    expect(trigger.textContent).toContain("16:9")
    await userEvent.click(trigger)
    const listbox = await screen.findByRole("listbox")
    expect(within(listbox).getByText("Landscape")).toBeTruthy()
    await userEvent.click(within(listbox).getByRole("option", { name: "9:16" }))
    expect(onValueChange).toHaveBeenCalledWith("9:16", expect.anything())
    await waitFor(() => expect(trigger.textContent).toContain("9:16"))
  })
})
