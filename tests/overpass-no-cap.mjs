// A "nearest N" list must not be built from a capped map query.
//
// Overpass does not sort by distance. `out center 30` returns SOME 30 elements, and a
// panel that then sorts those by distance shows "the nearest of an arbitrary 30" while
// looking exactly like "the nearest". Measured 2026-11-30 for the natural-wonders lookup
// (cap was 40): 130 entries within 8 km of Zermatt, 102 at Interlaken Ost, 177 at
// Zuerich HB. This test pins the four around-a-point lookups to an uncapped query, and
// names the one remaining capped query so that it stays a decision, not an oversight.
import { src, APP } from "./_src.mjs";
console.log("reading " + APP);

const grab = (n) => {
  const i = src.indexOf("function " + n + "(");
  if (i < 0) throw new Error("HARNESS FAILED -- function not found: " + n);
  let d = 0, started = false;
  for (let k = i; k < src.length; k++) {
    if (src[k] === "{") { d++; started = true; }
    else if (src[k] === "}") { d--; if (started && d === 0) return src.slice(i, k + 1); }
  }
  throw new Error("HARNESS FAILED -- unbalanced braces in " + n);
};

let pass = 0, fail = 0;
const chk = (n, c, d = "") => { if (c) { pass++; console.log("  ok   " + n); } else { fail++; console.log("  FAIL " + n + " :: " + d); } };

const capped = (body) => /out center \d+;/.test(body);
const uncapped = (body) => /out center;/.test(body) && !capped(body);

// control: the detector itself can tell the two apart
chk("control: a capped query is recognised as capped", capped("+`);out center 30;`);") && !uncapped("+`);out center 30;`);"));
chk("control: an uncapped query is recognised as uncapped", uncapped("+`);out center;`);") && !capped("+`);out center;`);"));

for (const [fn, what] of [
  ["overpass", "natural wonders (nearest five of everything within 8 km)"],
  ["overpassToilets", "toilets near a station"],
  ["layoverSpots", "layover step-out"],
  ["overpassFood", "food & shops"],
  ["overpassNamed", "nearest place by name"],
]) chk(`${fn}: ${what} asks without an output cap`, uncapped(grab(fn)), grab(fn).match(/out center[^`]*/)?.[0]);

// The en-route lookup searches a box along the whole route and is NOT a nearest-N list:
// each find is anchored to a stop afterwards. Its cap is a size limit on a corridor
// query. If it is ever removed or changed, this line makes that a visible decision.
chk("overpassBBox (en-route corridor) is the one query that keeps a cap, at 120", /out center 120;/.test(grab("overpassBBox")));
chk("no other capped map query exists in the app", (src.match(/out center \d+;/g) || []).length === 1, String((src.match(/out center \d+;/g) || []).length));

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
