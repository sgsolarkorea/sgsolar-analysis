import assert from "node:assert/strict";
import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import { agreedNumber, getMarketPrice, parseMarketPayload } from "./market";

function payload(overrides: Record<string, unknown> = {}) {
  return {
    collectedAt: "2026-11-27T09:00:00",
    smp: {
      land: { today: 120, yesterday: 119, diff: 1, date: "20261127" },
      jeju: { today: 121, yesterday: 123, diff: -2, date: "20261127" },
    },
    rec: {
      latest: 70000,
      price: 70000,
      prev: 70100,
      diff: -100,
      change: -100,
      date: "20261126",
      changeKnown: true,
      perKwh: 70.9,
      changePerKwh: -0.1,
    },
    ...overrides,
  };
}

describe("market payload", () => {
  it("keeps latest and price, and diff and change, as the same REC values", () => {
    const parsed = parseMarketPayload(payload());
    assert.ok(parsed);
    assert.equal(parsed.recPrice, 70000);
    assert.equal(parsed.recChange, -100);
    assert.equal(parsed.landSmp, 120);
    assert.equal(parsed.landChange, 1);
    assert.equal(parsed.jejuSmp, 121);
    assert.equal(parsed.jejuChange, -2);
  });

  it("rejects mismatched latest and price", () => {
    assert.equal(parseMarketPayload(payload({ rec: { latest: 70000, price: 71000, diff: 0, change: 0 } })), null);
  });

  it("rejects mismatched diff and change", () => {
    assert.equal(
      parseMarketPayload(payload({ rec: { latest: 70000, price: 70000, diff: -100, change: -200 } })),
      null,
    );
  });

  it("does not use perKwh as the REC price or the displayed change", () => {
    const parsed = parseMarketPayload(
      payload({
        rec: {
          latest: 70800,
          price: 70800,
          diff: 100,
          change: 100,
          date: "20261126",
          changeKnown: true,
          perKwh: 70.8,
          changePerKwh: 0.1,
        },
      }),
    );
    assert.ok(parsed);
    assert.equal(parsed.recPrice, 70800);
    assert.equal(parsed.recChange, 100);
    assert.notEqual(parsed.recChange, 0.1);
  });

  it("shows a rise, a fall, and a flat trade as their own values", () => {
    assert.equal(parseMarketPayload(payload({ rec: { latest: 70800, price: 70800, diff: 100, change: 100, changeKnown: true, date: "20261126" } }))?.recChange, 100);
    assert.equal(parseMarketPayload(payload({ rec: { latest: 70800, price: 70800, diff: -200, change: -200, changeKnown: true, date: "20261126" } }))?.recChange, -200);
    assert.equal(parseMarketPayload(payload({ rec: { latest: 70800, price: 70800, diff: 0, change: 0, changeKnown: true, date: "20261126" } }))?.recChange, 0);
  });

  it("keeps an unknown previous trade as unknown instead of flat", () => {
    const parsed = parseMarketPayload(
      payload({
        rec: {
          latest: 70800,
          price: 70800,
          prev: null,
          diff: null,
          change: null,
          date: "20261126",
          changeKnown: false,
        },
      }),
    );
    assert.ok(parsed);
    assert.equal(parsed.recPrice, 70800);
    assert.equal(parsed.recChange, null);
  });

  it("keeps the last confirmed trade date on a carried-forward payload", () => {
    const parsed = parseMarketPayload(
      payload({
        rec: {
          latest: 70000,
          price: 70000,
          diff: -100,
          change: -100,
          date: "20261126",
          changeKnown: true,
          carriedForward: true,
        },
      }),
    );
    assert.ok(parsed);
    assert.equal(parsed.recDate, "20261126");
    assert.equal(parsed.recChange, -100);
  });

  it("marks old collected data as stale and refuses a missing file", async () => {
    const stale = parseMarketPayload(
      payload({ collectedAt: "2026-01-01T00:00:00", smp: { land: { today: 120, diff: 1, date: "20260101" }, jeju: { today: 121, diff: -2, date: "20260101" } } }),
    );
    assert.ok(stale);
    assert.equal(stale.isStale, true);
    assert.equal(stale.recChange, -100);

    const previousFile = process.env.MARKET_DATA_FILE;
    const previousUrl = process.env.MARKET_DATA_URL;
    process.env.MARKET_DATA_FILE = join(tmpdir(), "sgsolar-missing-market.json");
    delete process.env.MARKET_DATA_URL;
    const missing = await getMarketPrice();
    assert.equal(missing.liveQuote, false);
    assert.equal(missing.isFallback, true);
    assert.equal(missing.recChange, null);

    process.env.MARKET_DATA_URL = "https://example.invalid/market_data.json";
    const mixed = await getMarketPrice();
    assert.equal(mixed.liveQuote, false);

    const dir = await mkdtemp(join(tmpdir(), "sgsolar-market-"));
    const file = join(dir, "market_data.json");
    await writeFile(file, JSON.stringify(payload()), "utf8");
    delete process.env.MARKET_DATA_URL;
    process.env.MARKET_DATA_FILE = file;
    const loaded = await getMarketPrice({ address: "제주특별자치도 제주시" });
    assert.equal(loaded.liveQuote, true);
    assert.equal(loaded.smpRegion, "jeju");
    assert.equal(loaded.smpPrice, 121);
    assert.equal(loaded.recChange, -100);

    if (previousFile === undefined) delete process.env.MARKET_DATA_FILE;
    else process.env.MARKET_DATA_FILE = previousFile;
    if (previousUrl === undefined) delete process.env.MARKET_DATA_URL;
    else process.env.MARKET_DATA_URL = previousUrl;
  });

  it("agrees only when both fields are the same", () => {
    assert.equal(agreedNumber(70000, 70000), 70000);
    assert.equal(agreedNumber(-100, -100), -100);
    assert.equal(agreedNumber(undefined, 70000), 70000);
    assert.equal(agreedNumber(null, null), null);
    assert.equal(agreedNumber(70000, 70100), "conflict");
  });
});
