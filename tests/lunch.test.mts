import test from "node:test"; import assert from "node:assert/strict";
import { calculate, DEFAULTS, MAX_SHARE, parseInputs, route } from "../lib/lunch.ts";
test("the worked example in the plan", () => { const r = calculate(DEFAULTS); assert.equal(r.meals, 624); assert.equal(r.monthly, 2995.2); assert.equal(r.employee, 4.7); assert.equal(r.taxCase, "none"); });
test("the limit is 7.80 and one cent more loses it", () => { assert.equal(MAX_SHARE, 7.8); assert.equal(calculate({ ...DEFAULTS, price: 13, share: 7.8 }).taxCase, "none"); assert.equal(calculate({ ...DEFAULTS, price: 13, share: 7.81 }).taxCase, "over"); });
test("employee pays less than the meal value: flat tax on the gap", () => { const r = calculate({ ...DEFAULTS, price: 7.9, share: 7.8 }); assert.equal(r.taxCase, "flat"); assert.equal(r.employee, 0.1); assert.equal(r.tax, Math.round(r.meals * 1.15 * 100) / 100); });
test("the recommended share is tax free over the whole menu", () => { for (const price of [7.9, 8.5, 9.5, 10.4]) { const s = calculate({ ...DEFAULTS, price }).recommendedShare; assert.equal(calculate({ ...DEFAULTS, price, share: s }).taxCase, "none"); } });
test("bad input is contained", () => { const i = parseInputs({ staff: -5, price: "abc", share: 1e9 }); assert.equal(i.staff, 1); assert.equal(i.price, 9.5); assert.equal(i.share, 20); });
test("routing", () => { assert.equal(route(20, "90402").route, "catering"); assert.equal(route(80, "90402").route, "hot"); assert.equal(route(40, "91052").route, "nurture"); assert.equal(route(500, "80331").route, "other city"); });
