// A failed lookup must not be REMEMBERED as "no data".
//
// destWeather, destAir, routeElevation and wikiSummary each keep a per-place
// cache so a second card for the same place costs nothing. Until 2026-12-01 a
// failed request went into that cache as null and stayed there: one dropped
// packet on a train made the weather / air / elevation / Wikipedia text for that
// place "unknown" until the page was reloaded, and for Wikipedia it read exactly
// like "this place has no article". The app's own rule, written at the fog
// fetchers, is "an outage must not be cached as a verdict" -- these four broke it.
//
// What must hold, per fetcher:
//   1. fail, then succeed  -> the second call shows the data (asks the server again)
//   2. an HTTP error page (503 / 429) counts as a failure, not as an answer
//   3. success is still cached: a second call does NOT fetch again (control)
// And for wikiSummary only:
//   4. a 404 / disambiguation is a genuine "no article" and stays cached
import { src, APP } from "./_src.mjs";
console.log("reading " + APP);
const grab = (n) => {
  const i = src.indexOf("function " + n + "(");
  if (i < 0) throw new Error("HARNESS FAILED -- function not found: " + n);
  const start = src.slice(i - 6, i) === "async " ? i - 6 : i;
  let d = 0, started = false;
  for (let k = i; k < src.length; k++) {
    if (src[k] === "{") { d++; started = true; }
    else if (src[k] === "}") { d--; if (started && d === 0) return src.slice(start, k + 1); }
  }
  throw new Error("HARNESS FAILED -- unbalanced braces in " + n);
};

let pass = 0, fail = 0;
const chk = (n, c, d = "") => { if (c) { pass++; console.log("  ok   " + n); } else { fail++; console.log("  FAIL " + n + " :: " + d); } };

/* script = what fetch does on each successive call:
     "net"  -> rejects (no network)
     "503"  -> answers HTTP 503 with a JSON error body
     "404"  -> answers HTTP 404
     "ok"   -> answers 200 with BODY                                       */
const make = (fnName, cacheName, body) => (script) => new Function("SCRIPT", "BODY", `
  let calls = 0;
  const fetch = async () => {
    const step = SCRIPT[Math.min(calls, SCRIPT.length - 1)]; calls++;
    if (step === "net") throw new TypeError("Failed to fetch");
    if (step === "503") return { ok:false, status:503, json: async () => ({ error:true, reason:"busy" }) };
    if (step === "404") return { ok:false, status:404, json: async () => ({ type:"https://mediawiki.org/wiki/HyperSwitch/errors/not_found" }) };
    return { ok:true, status:200, json: async () => BODY };
  };
  const ${cacheName} = {};
  const AQ_POLLEN = { birch_pollen: 1 };   // destAir reads its keys to build the URL
  ${grab(fnName)}
  return { call: (...a) => ${fnName}(...a), calls: () => calls };
`)(script, body);

const WX = { hourly: { time: ["2026-12-01T12:00"] }, daily: { time: ["2026-12-01"] } };
const AQ = { hourly: { time: ["2026-12-01T12:00"], european_aqi: [20] } };
const EL = { elevation: [3496] };
const WK = { type: "standard", title: "Jungfraujoch", extract: "A saddle." };

const fetchers = [
  { name: "weather",   fn: "destWeather",    cache: "wxCache",   body: WX, args: [46.5, 7.98],
    good: v => v && v.hourly && v.hourly.time.length === 1 },
  { name: "air",       fn: "destAir",        cache: "aqCache",   body: AQ, args: [46.5, 7.98],
    good: v => v && Array.isArray(v.european_aqi) },
  { name: "elevation", fn: "routeElevation", cache: "elevCache", body: EL, args: [[{ x: 7.98, y: 46.5 }]],
    good: v => Array.isArray(v) && v[0] === 3496 },
  { name: "wikipedia", fn: "wikiSummary",    cache: "wikiCache", body: WK, args: ["Jungfraujoch", "de"],
    good: v => v && v.title === "Jungfraujoch" },
];

for (const f of fetchers) {
  const run = make(f.fn, f.cache, f.body);

  // CONTROL first: the stub must be able to deliver data, or every check below is vacuous.
  const healthy = run(["ok"]);
  const h1 = await healthy.call(...f.args);
  chk(`${f.name} control: a healthy answer is returned`, f.good(h1), JSON.stringify(h1));
  await healthy.call(...f.args);
  chk(`${f.name} control: a success is still cached (no second fetch)`, healthy.calls() === 1,
      `fetched ${healthy.calls()} times -- the fix must not turn off caching`);

  const net = run(["net", "ok"]);
  const n1 = await net.call(...f.args);
  chk(`${f.name}: a network failure still returns null to the caller`, n1 === null, JSON.stringify(n1));
  const n2 = await net.call(...f.args);
  chk(`${f.name}: after a network failure the next call asks again and gets the data`, f.good(n2),
      `got ${JSON.stringify(n2)} after ${net.calls()} fetch(es) -- the outage was cached as "no data"`);

  const http = run(["503", "ok"]);
  const e1 = await http.call(...f.args);
  chk(`${f.name}: an HTTP 503 is not shown as data`, !f.good(e1), JSON.stringify(e1));
  const e2 = await http.call(...f.args);
  chk(`${f.name}: after an HTTP 503 the next call asks again and gets the data`, f.good(e2),
      `got ${JSON.stringify(e2)} after ${http.calls()} fetch(es) -- the error page was cached as an answer`);
}

// wikiSummary only: a genuine "no article" stays cached -- asking Wikipedia again
// on every card for a place that has no article would just hammer it.
const wrun = make("wikiSummary", "wikiCache", WK);
const missing = wrun(["404", "ok"]);
const m1 = await missing.call("Nowhere", "de");
await missing.call("Nowhere", "de");
chk("wikipedia: a 404 returns null", m1 === null, JSON.stringify(m1));
chk("wikipedia: a 404 is a real 'no article' and stays cached", missing.calls() === 1,
    `fetched ${missing.calls()} times`);
const disamb = make("wikiSummary", "wikiCache", { type: "disambiguation" })(["ok"]);
const d1 = await disamb.call("Bern", "de"); await disamb.call("Bern", "de");
chk("wikipedia: a disambiguation page returns null and stays cached", d1 === null && disamb.calls() === 1,
    `${JSON.stringify(d1)} / ${disamb.calls()} fetches`);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
