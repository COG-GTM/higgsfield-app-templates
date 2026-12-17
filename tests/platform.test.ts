import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import {
  PlatformError,
  createPlatformClient,
  isModelId,
} from "@/generation/platform"

type Call = { url: string; init: RequestInit }

function client(respond: (call: Call) => Response) {
  const calls: Call[] = []
  const fetch = vi.fn(
    async (url: string | URL | Request, init?: RequestInit) => {
      const call = { url: String(url), init: init ?? {} }
      calls.push(call)
      return respond(call)
    }
  )
  return {
    calls,
    api: createPlatformClient({
      apiKey: "key-id:key-secret",
      baseUrl: "https://platform.example.com/",
      fetch: fetch as unknown as typeof globalThis.fetch,
    }),
  }
}

beforeEach(() => {
  vi.spyOn(console, "info").mockImplementation(() => undefined)
})
afterEach(() => vi.restoreAllMocks())

describe("isModelId", () => {
  it("accepts catalog-style paths and rejects traversal", () => {
    expect(isModelId("kling-video/v3.0/std/text-to-video")).toBe(true)
    expect(isModelId("../secrets")).toBe(false)
    expect(isModelId("a/../b")).toBe(false)
    expect(isModelId("/absolute")).toBe(false)
    expect(isModelId("")).toBe(false)
  })
})

describe("createPlatformClient", () => {
  it("submits JSON to the model path and maps the queued response", async () => {
    const { api, calls } = client(() =>
      Response.json({
        request_id: "req-1",
        status: "in_queue",
        status_url: "https://platform.example.com/requests/req-1/status",
      })
    )
    const queued = await api.submit("flux/text", { prompt: "hi" })
    expect(queued).toEqual({
      status: "in_queue",
      requestId: "req-1",
      statusUrl: "https://platform.example.com/requests/req-1/status",
      cancelUrl: "",
    })
    expect(calls[0]!.url).toBe("https://platform.example.com/flux/text")
    expect(calls[0]!.init.method).toBe("POST")
    expect(calls[0]!.init.body).toBe(JSON.stringify({ prompt: "hi" }))
    const headers = calls[0]!.init.headers as Record<string, string>
    expect(headers["Content-Type"]).toBe("application/json")
    expect(headers.Authorization).toBeTruthy()
  })

  it("defaults a queued status and fails when request_id is missing", async () => {
    const ok = client(() => Response.json({ request_id: "r" }))
    expect((await ok.api.submit("m", {})).status).toBe("queued")
    const bad = client(() => Response.json({ status: "queued" }))
    await expect(bad.api.submit("m", {})).rejects.toMatchObject({
      name: "PlatformError",
      status: 502,
      message: "Platform response missing request_id",
    })
  })

  it("rejects invalid model ids without calling the platform", async () => {
    const { api, calls } = client(() => Response.json({}))
    await expect(api.submit("../x", {})).rejects.toMatchObject({
      status: 400,
      message: "Invalid model",
    })
    expect(calls).toHaveLength(0)
  })

  it("maps image and video status payloads", async () => {
    const { api, calls } = client(() =>
      Response.json({
        request_id: "a b",
        status: "completed",
        images: [{ url: "https://cdn/1.png" }, { nope: true }, "bad"],
        video: { url: "https://cdn/v.mp4" },
        error: { detail: "partial" },
      })
    )
    expect(await api.status("a b")).toEqual({
      status: "completed",
      requestId: "a b",
      images: [{ url: "https://cdn/1.png" }],
      video: { url: "https://cdn/v.mp4" },
      error: { detail: "partial" },
    })
    expect(calls[0]!.url).toBe(
      "https://platform.example.com/requests/a%20b/status"
    )
    expect(calls[0]!.init.method).toBe("GET")
    expect(calls[0]!.init.body).toBeUndefined()
  })

  it("treats empty and non-object status bodies as unknown", async () => {
    const empty = client(() => new Response(""))
    expect(await empty.api.status("r")).toEqual({
      status: "unknown",
      requestId: "",
    })
    const list = client(() => Response.json([1, 2]))
    expect(await list.api.status("r")).toEqual({
      status: "unknown",
      requestId: "",
    })
  })

  it("posts an empty body to cancel", async () => {
    const { api, calls } = client(() => new Response(null, { status: 202 }))
    await api.cancel("req-9")
    expect(calls[0]!.url).toBe(
      "https://platform.example.com/requests/req-9/cancel"
    )
    expect(calls[0]!.init.body).toBe("{}")
  })

  it("requires a request id for status and cancel", async () => {
    const { api } = client(() => Response.json({}))
    await expect(api.status("")).rejects.toThrow("Missing request id")
    await expect(api.cancel("")).rejects.toThrow("Missing request id")
  })

  it("turns error responses into PlatformError with the detail message", async () => {
    const detailed = client(() =>
      Response.json({ detail: "Not enough credits" }, { status: 402 })
    )
    const error = await detailed.api.status("r").catch((caught) => caught)
    expect(error).toBeInstanceOf(PlatformError)
    expect(error.status).toBe(402)
    expect(error.message).toBe("Not enough credits")

    const text = client(() => new Response("gateway down", { status: 503 }))
    const plain = await text.api.status("r").catch((caught) => caught)
    expect(plain.message).toBe("Platform request failed (503)")
    expect(plain.body).toBe("gateway down")
  })
})
