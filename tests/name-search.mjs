// Runs the REAL "nearest place by name" functions out of the assembled app (ROADMAP T18).
// Defended: what the passenger types is matched literally and cannot break out of the map
// query; the search runs on a tap or Enter, never while typing; the list is the nearest three
// with the total said; "nearest" is said to be a straight line; the trip is handed to the
// planner with the stop nearest the PLACE; and an outage is never shown as "nothing found".
import { src, APP } from "./_src.mjs";
console.log("reading " + APP);

const grab = (n) => {
  const i = src.indexOf("function " + n + "(");
  if (i < 0) throw new Error("HARNESS FAILED -- function not found: " + n);
  const start = src.slice(Math.max(0, i - 6), i) === "async " ? i - 6 : i;
  let d = 0, started = false;
  for (let k = i; k < src.length; k++) {
    if (src[k] === "{") { d++; started = true; }
    else if (src[k] === "}") { d--; if (started && d === 0) return src.slice(start, k + 1); }
  }
  throw new Error("HARNESS FAILED -- unbalanced braces in " + n);
};
const constLine = (name) => {
  const m = new RegExp("^const " + name + "=.*$", "m").exec(src);
  if (!m) throw new Error("HARNESS FAILED -- constant line not found: " + name);
  return m[0];
};

let pass = 0, fail = 0;
const chk = (n, c, d = "") => { if (c) { pass++; console.log("  ok   " + n); } else { fail++; console.log("  FAIL " + n + " :: " + d); } };

const captured = [];
const world = { stops: [], stopsThrow: false, calls: [] };
const inputs = { iFrom: { value: "" }, iTo: { value: "" }, fFrom: { classList: { add: () => {} } }, fTo: { classList: { add: () => {} } } };
const N = new Function("overpassQuery", "world", "inputs", `
  const CP=c=>String.fromCodePoint(c);
  let fromName="", toName="";
  const $=id=>inputs[id];
  const nearbyStops=async(lat,lon)=>{ world.calls.push("nearbyStops:"+lat+","+lon); if(world.stopsThrow) throw new Error("HTTP 429"); return world.stops; };
  const setTab=t=>world.calls.push("setTab:"+t);
  const setWhen=m=>world.calls.push("setWhen:"+m);
  const scrollTo=()=>world.calls.push("scrollTo");
  ${constLine("FOOD_SHOP_M")}
  ${constLine("LATE_AFTER_MIN")}
  ${constLine("OH_DAYS")}
  ${constLine("NAME_SEARCH_M")}
  ${constLine("NAME_SKIP_AMENITY")}
  ${grab("esc")}
  ${grab("haversineKm")}
  ${grab("foodType")}
  ${grab("hoursRules")}
  ${grab("hoursOnDay")}
  ${grab("hoursMark")}
  ${grab("nameSearchPattern")}
  ${grab("overpassNamed")}
  ${grab("namedRows")}
  ${grab("nameFinderHTML")}
  ${grab("namedCardHTML")}
  ${grab("tripToPlace")}
  return { nameSearchPattern, overpassNamed, namedRows, nameFinderHTML, namedCardHTML, tripToPlace, ends:()=>({fromName,toName}) };
`)((key, q) => { captured.push({ key, q }); return Promise.resolve([]); }, world, inputs);

const MO = 1, SU = 0;

// ---- what the passenger typed -> the text inside the query's quotes ----
chk("control: too short -> no search", N.nameSearchPattern("") === "" && N.nameSearchPattern("ab") === "" && N.nameSearchPattern("  a  ") === "" && N.nameSearchPattern(undefined) === "");
chk("a plain name passes through unchanged", N.nameSearchPattern("Subway") === "Subway");
chk("spaces are trimmed and collapsed", N.nameSearchPattern("  Burger   King ") === "Burger King");
chk("an apostrophe needs no escaping", N.nameSearchPattern("McDonald's") === "McDonald's");
chk("a dot is matched literally, not as 'any character'", N.nameSearchPattern("a.b.c") === "a\\\\.b\\\\.c", N.nameSearchPattern("a.b.c"));
chk("a typed double quote is escaped", N.nameSearchPattern('say "hi"') === 'say \\"hi\\"', N.nameSearchPattern('say "hi"'));
// the injection attempt: a typed quote must never be able to close the string
const hostile = N.nameSearchPattern('x"];node(1);out;//');
chk("a typed quote cannot end the query string (no unescaped quote survives)", !/(^|[^\\])(\\\\)*"/.test(hostile), hostile);
chk("a typed backslash-quote cannot do it either", !/(^|[^\\])(\\\\)*"/.test(N.nameSearchPattern('x\\"];out;')), N.nameSearchPattern('x\\"];out;'));
chk("regex operators typed by accident are literal", N.nameSearchPattern("C&A (City)*") === "C&A \\\\(City\\\\)\\\\*", N.nameSearchPattern("C&A (City)*"));

// ---- the query ----
N.overpassNamed(47.4535, 8.5802, "Subway");
const q = captured[0]?.q || "";
chk("query searches name and brand, each over amenities and shops, within 8 km",
  ['[name~"Subway",i][amenity]', '[name~"Subway",i][shop]', '[brand~"Subway",i][amenity]', '[brand~"Subway",i][shop]'].every(part => q.includes("nwr(around:8000,47.4535,8.5802)" + part)), q);
chk("query has no output cap", /out center;$/.test(q) && !/out center \d/.test(q), q.slice(-20));
chk("cache key is namespaced and ignores letter case", captured[0].key === "name:47.4535,8.5802,subway", captured[0].key);

// ---- the rows ----
const LAT = 47.0, LON = 8.0;
const node = (metres, tags, lonShift = 0) => ({ type: "node", lat: LAT + metres / 111195, lon: LON + lonShift, tags });
let found = N.namedRows([
  node(5400, { amenity: "fast_food", name: "Subway", opening_hours: "Mo-Su 10:00-23:00" }),
  node(3100, { amenity: "fast_food", name: "Subway" }),
  node(700, { amenity: "parking", name: "Parkplatz Subway" }),
  node(6100, { shop: "convenience", brand: "Subway" }),
  node(7900, { amenity: "restaurant", name: "Subway Grill" }),
  node(9000, { amenity: "fast_food", name: "Subway" }),
], LAT, LON, MO);
chk("nearest first, three shown, total counts every match", found.top.map(p => p.metres).join(",") === "3100,5400,6100" && found.total === 4, found.top.map(p => p.metres).join(",") + " total=" + found.total);
chk("a car park named after the place is not the place", !found.top.some(p => p.name === "Parkplatz Subway"));
chk("anything beyond 8 km is dropped even if the server returned it", found.total === 4);
chk("a brand stands in for a missing name", found.top[2].name === "Subway" && found.top[2].kind === "convenience store");
chk("hours marks come from the same reader as the food panel", found.top[1].mark.late === true && found.top[1].mark.till === "23:00" && found.top[0].hours === "");
found = N.namedRows([node(300, { amenity: "pharmacy", name: "Apotheke Nord" }), { type: "way", center: { lat: LAT + 300 / 111195, lon: LON }, tags: { amenity: "pharmacy", name: "Apotheke Nord" } }], LAT, LON, MO);
chk("a kind the food panel does not know is still labelled, from the map's own tag", found.total === 1 && found.top[0].kind === "pharmacy", JSON.stringify(found.top[0]));
chk("control: nothing matching -> an empty list with total 0", N.namedRows([], LAT, LON, MO).total === 0 && N.namedRows(null, LAT, LON, MO).top.length === 0);

// ---- the card ----
const place = N.namedRows([node(3160, { amenity: "fast_food", name: "Sub <b>", opening_hours: "Mo-Sa 08:00-20:00" })], LAT, LON, SU).top[0];
const card = N.namedCardHTML(place, "Kloten <i>");
chk("distance over 1 km is shown in km", card.includes("3.2&#8201;km"), card.match(/wmeta">[^<]*/)?.[0]);
chk("distance under 1 km is shown in metres", N.namedCardHTML(N.namedRows([node(430, { amenity: "restaurant", name: "D" })], LAT, LON, MO).top[0], "X").includes("430&#8201;m"));
chk("name and station are escaped", card.includes("Sub &lt;b&gt;") && card.includes("Plan the trip from Kloten &lt;i&gt;") && !card.includes("<i>"));
chk("the trip button carries the PLACE's coordinates", card.includes(`tripToPlace(this,${place.lat},${place.lon})`));
chk("closed today is marked on the card", card.includes("<b>closed today</b>"));

// ---- the finder: a tap or Enter, never typing ----
const finder = N.nameFinderHTML();
chk("the finder has a button that runs the search", finder.includes('onclick="findNamed(this)"'));
chk("Enter runs the search too", /onkeydown="if\(event\.key==='Enter'\)/.test(finder));
chk("nothing runs while typing (no oninput / onkeyup / onchange)", !/oninput|onkeyup|onchange/.test(finder));
const findNamed = grab("findNamed");
chk("an outage is not shown as 'nothing found'", findNamed.includes("els===null") && findNamed.includes("not the same as there being no"));
chk("'nothing found' says the map may simply not have it", findNamed.includes("a place can exist and still be missing here"));
chk("the result says it is a straight line and names the total", findNamed.includes("Nearest in a straight line") && findNamed.includes("found.total"));
chk("a newer search wins over an older one still loading", findNamed.includes("box.dataset.q!==my"));
const loadFood = grab("loadFood");
chk("the finder is offered with results AND when the panel found nothing", (loadFood.match(/nameFinderHTML\(\)/g) || []).length === 2);
chk("the finder is not offered on an outage (the panel un-loads there)", !/els===null\)\{[^}]*nameFinderHTML/.test(loadFood));
chk("the panel carries its station and coordinates for the finder", grab("foodExpanderHTML").includes('data-lat="${lat}"') && grab("foodExpanderHTML").includes('data-stn="${esc(place.name||"")}"'));
chk("help sheet explains the name search", /Find nearest/.test(src.slice(0, src.indexOf("<script>"))), "no help text for a new visible control");

// ---- the trip ----
const button = (station) => {
  const msg = { textContent: "" };
  return { msg, closest: () => ({ dataset: { stn: station } }), parentElement: { querySelector: () => msg } };
};
const reset = () => { world.calls.length = 0; world.stopsThrow = false; inputs.iFrom.value = ""; inputs.iTo.value = ""; };

reset(); world.stops = [{ name: "Rümlang, Hofwisen", distance: 120 }, { name: "Rümlang, Bahnhof", distance: 600 }];
let b = button("Kloten, Zum Wilden Mann");
await N.tripToPlace(b, 47.4512, 8.5383);
chk("the stop is looked up at the PLACE's coordinates", world.calls[0] === "nearbyStops:47.4512,8.5383", world.calls[0]);
chk("the planner gets this station as origin and the place's nearest stop as destination", inputs.iFrom.value === "Kloten, Zum Wilden Mann" && inputs.iTo.value === "Rümlang, Hofwisen" && N.ends().toName === "Rümlang, Hofwisen");
chk("it switches to the journey tab and plans for now", world.calls.includes("setTab:jrn") && world.calls.includes("setWhen:now"));

reset(); world.stopsThrow = true; b = button("Kloten, Zum Wilden Mann");
await N.tripToPlace(b, 47.4512, 8.5383);
chk("a failed stop lookup is said as a failure, and nothing is planned", /not the same as no stop/.test(b.msg.textContent) && !world.calls.includes("setTab:jrn") && inputs.iTo.value === "", b.msg.textContent);

reset(); world.stops = []; b = button("Kloten, Zum Wilden Mann");
await N.tripToPlace(b, 47.4512, 8.5383);
chk("no stop near the place is said plainly, and nothing is planned", /no stop near/.test(b.msg.textContent) && !world.calls.includes("setTab:jrn"));

reset(); world.stops = [{ name: "Kloten, Zum Wilden Mann", distance: 430 }]; b = button("Kloten, Zum Wilden Mann");
await N.tripToPlace(b, 47.4498, 8.5817);
chk("a place whose nearest stop is THIS stop gets no trip, and the walk is said", /this one, about 430 m/.test(b.msg.textContent) && !world.calls.includes("setTab:jrn") && inputs.iTo.value === "", b.msg.textContent);

chk("the trip never geocodes: it asks the timetable for stops, nothing else", !grab("tripToPlace").includes("geocodePlace") && grab("tripToPlace").includes("nearbyStops("));

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
