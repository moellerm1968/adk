import { describe, expect, it, vi } from "vitest";
import { SseBroker } from "../src/sse-broker.js";

describe("SseBroker", () => {
  it("broadcasts messages to all registered clients", () => {
    const broker = new SseBroker();
    const write = vi.fn();
    const response = { write } as unknown as import("express").Response;

    broker.addClient(response);
    broker.broadcast({ type: "state_changed", payload: { ok: true } });
    broker.removeClient(response);

    expect(write).toHaveBeenCalledOnce();
    expect(write.mock.calls[0][0]).toContain("state_changed");
  });
});
