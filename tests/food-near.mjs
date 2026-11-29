// Runs the REAL "Food & shops near" functions out of the assembled app. No browser needed.
// Defended: the 24/7 and open-late marks come only from hours text the parser fully reads
// (anything else gets NO mark, never a guessed one); the list is nearest-first inside each
// group's own radius; the nearest 24/7 and open-late places cannot be crowded out; the
// query asks without an output cap; and the expander is wired where the toilets one is.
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
const F = new Function("overpassQuery", `
  const CP=c=>String.fromCodePoint(c);
  ${constLine("FOOD_SHOP_M")}
  ${constLine("LATE_AFTER_MIN")}
  ${constLine("OH_DAYS")}
  ${grab("esc")}
  ${grab("haversineKm")}
  ${grab("overpassFood")}
  ${grab("foodType")}
  ${grab("hoursRules")}
  ${grab("hoursOnDay")}
  ${grab("hoursMark")}
  ${grab("foodRows")}
  ${grab("foodExpanderHTML")}
  ${grab("foodCardHTML")}
  return { overpassFood, foodType, hoursRules, hoursMark, foodRows, foodExpanderHTML, foodCardHTML };
`)((key, q) => { captured.push({ key, q }); return Promise.resolve([]); });

const SU = 0, MO = 1, TU = 2, WE = 3, TH = 4, FR = 5, SA = 6;
const mark = (text, day) => { const m = F.hoursMark(text, day); return m.always ? "24/7" : m.late ? "late:" + m.till : m.closed ? "closed" : ""; };

// ---- the marks ----
// control: no text -> no mark, so a positive below cannot be a default
chk("control: no hours text -> no mark", mark("", MO) === "" && mark(undefined, MO) === "");
chk("'24/7' -> 24/7 on any day", mark("24/7", MO) === "24/7" && mark("24/7", SU) === "24/7");
chk("'Mo-Su 00:00-24:00' is 24/7 too", mark("Mo-Su 00:00-24:00", WE) === "24/7");
chk("all day on weekdays only is NOT 24/7 (it is open late on those days)", mark("Mo-Fr 00:00-24:00", MO) === "late:24:00" && mark("Mo-Fr 00:00-24:00", SA) === "closed", mark("Mo-Fr 00:00-24:00", MO));
chk("closing at exactly 22:00 is not late", mark("Mo-Sa 06:00-22:00", MO) === "");
chk("closing at 22:30 is late, with the time", mark("Mo-Sa 06:00-22:30", MO) === "late:22:30");
chk("'Mo-Su 06:00-24:00' -> late till 24:00", mark("Mo-Su 06:00-24:00", TU) === "late:24:00");
chk("the mark is for TODAY: late on Saturday only", mark("Mo-Fr 07:00-19:00; Sa 08:00-23:30", FR) === "" && mark("Mo-Fr 07:00-19:00; Sa 08:00-23:30", SA) === "late:23:30");
chk("a day the text does not list -> closed today", mark("Mo-Fr 07:00-19:00; Sa 08:00-23:30", SU) === "closed");
chk("control: an ordinary open day gets neither closed nor late", mark("Mo-Fr 07:00-19:00; Sa 08:00-23:30", FR) === "");
chk("'Su off' -> closed today on Sunday only", mark("Mo-Sa 10:00-20:00; Su off", SU) === "closed" && mark("Mo-Sa 10:00-20:00; Su off", SA) === "");
chk("yesterday runs past midnight -> NOT said closed today (the door may still be open at 01:00)", mark("Fr,Sa 17:00-02:00", SU) === "" && mark("Fr,Sa 17:00-02:00", MO) === "closed", mark("Fr,Sa 17:00-02:00", SU) + "|" + mark("Fr,Sa 17:00-02:00", MO));
chk("unreadable text is never said closed today", mark("Mo-Fr 08:00-23:00; PH -1 day 07:30-17:00", SU) === "" && mark("", SU) === "");
chk("past midnight: comma-joined day rules, each read for its own day",
  mark("Mo-We 08:00-01:00, Th 08:00-03:00, Fr 08:00-06:00", MO) === "late:01:00" && mark("Mo-We 08:00-01:00, Th 08:00-03:00, Fr 08:00-06:00", TH) === "late:03:00",
  mark("Mo-We 08:00-01:00, Th 08:00-03:00, Fr 08:00-06:00", TH));
chk("day list + two time ranges", mark("Mo,We 08:00-12:00,14:00-23:00", WE) === "late:23:00" && mark("Mo,We 08:00-12:00,14:00-23:00", TU) === "closed");
chk("'Su,PH closed' closes Sunday and leaves Monday late", mark("Mo-Sa 06:00-23:00; Su,PH closed", SU) === "closed" && mark("Mo-Sa 06:00-23:00; Su,PH closed", MO) === "late:23:00");
chk("a later ';' rule replaces an earlier one for its day (open till 18:00 is neither late nor closed)", mark("Mo-Su 06:00-23:00; Su 08:00-18:00", SU) === "" && mark("Mo-Su 06:00-23:00; Su 08:00-18:00", MO) === "late:23:00");
chk("a day range that wraps the week (Fr-Mo)", mark("Fr-Mo 10:00-23:00", SU) === "late:23:00" && mark("Fr-Mo 10:00-23:00", WE) === "closed");
// texts the parser must REFUSE: each has a readable late part, and still gets no mark
for (const unread of [
  "Mo-Fr 08:00-23:00; PH -1 day 07:30-17:00",
  "Mo-Fr 08:00-23:00 \"by appointment\"",
  "Jan-Mar Mo-Fr 08:00-23:00",
  "Mo-Fr 08:00-23:00; Sa sunrise-sunset",
  "Mo-Fr 22:00+",
  "week 1-52 Mo-Fr 08:00-23:00",
  "Mo-Fr 08:00-23:00; Xx 08:00-23:00",
]) chk("unreadable text gets NO mark, not a guessed one: " + unread, F.hoursRules(unread) === null && mark(unread, MO) === "", JSON.stringify(F.hoursRules(unread)));

// ---- the types ----
chk("gas station says 'with shop' only when the map tags one", F.foodType({ amenity: "fuel", shop: "convenience" }).l === "gas station with shop" && F.foodType({ amenity: "fuel" }).l === "gas station" && F.foodType({ amenity: "fuel", shop: "no" }).l === "gas station");
chk("control: an unrelated tag set has no type", F.foodType({ shop: "clothes" }) === null && F.foodType({}) === null);
chk("supermarket is a shop, fast food is a place to eat", F.foodType({ shop: "supermarket" }).g === "shop" && F.foodType({ amenity: "fast_food" }).g === "eat");

// ---- the rows ----
const LAT = 47.0, LON = 8.0;
const north = (metres) => LAT + metres / 111195;   // metres north of the station
const node = (metres, tags, lonShift = 0) => ({ type: "node", lat: north(metres), lon: LON + lonShift, tags });
const names = (list) => list.map(p => p.name).join(",");

let rows = F.foodRows([
  node(400, { shop: "supermarket", name: "Shop400" }),
  node(600, { shop: "supermarket", name: "Shop600" }),
  node(200, { amenity: "restaurant", name: "Eat200" }),
  node(400, { amenity: "restaurant", name: "Eat400" }),
  node(1200, { amenity: "fuel", name: "Fuel1200" }),
  node(1700, { amenity: "fuel", name: "Fuel1700" }),
], LAT, LON, MO);
chk("each group keeps only what is inside ITS radius (shops 500, eat 300, fuel 1500)", names(rows.shops) === "Shop400,Fuel1200" && names(rows.eat) === "Eat200", names(rows.shops) + " | " + names(rows.eat));

rows = F.foodRows([
  node(100, { shop: "kiosk" }),
  node(150, { amenity: "fuel" }),
  node(160, { amenity: "fuel", operator: "Migrol" }, 0.001),
  node(200, { shop: "supermarket", brand: "Coop" }),
], LAT, LON, MO);
chk("an unnamed shop is dropped; an unnamed gas station is kept under a plain name; brand or operator stand in for a name", names(rows.shops) === "Gas station,Migrol,Coop", names(rows.shops));

rows = F.foodRows([
  node(300, { shop: "supermarket", name: "Coop" }),
  { type: "way", center: { lat: north(300), lon: LON }, tags: { shop: "supermarket", name: "Coop" } },
  node(100, { shop: "supermarket", name: "Coop" }, 0.002),
], LAT, LON, MO);
chk("a node and its building at one spot are one shop; the same name elsewhere is a second shop", rows.shops.length === 2, String(rows.shops.length));
chk("nearest first", rows.shops[0].metres < rows.shops[1].metres);

const crowd = [];
for (let i = 0; i < 7; i++) crowd.push(node(50 + i * 10, { shop: "bakery", name: "Bakery" + i }, i * 0.0005));
rows = F.foodRows(crowd.concat([node(450, { shop: "supermarket", name: "PlainFar" })]), LAT, LON, MO);
chk("control: with no marks, the far shop is NOT in the six", rows.shops.length === 6 && !names(rows.shops).includes("PlainFar"), names(rows.shops));
rows = F.foodRows(crowd.concat([
  node(450, { shop: "convenience", name: "LateFar", opening_hours: "Mo-Su 06:00-24:00" }),
  node(1400, { amenity: "fuel", name: "AlwaysFar", opening_hours: "24/7" }),
]), LAT, LON, MO);
chk("the nearest 24/7 place and the nearest open-late place are guaranteed a row", rows.shops.length === 6 && names(rows.shops).includes("LateFar") && names(rows.shops).includes("AlwaysFar"), names(rows.shops));
rows = F.foodRows(crowd.concat([node(1300, { amenity: "fuel", name: "FuelNoHours" })]), LAT, LON, MO);
chk("the nearest gas station is guaranteed a row even with no hours in the map", rows.shops.length === 6 && names(rows.shops).includes("FuelNoHours"), names(rows.shops));
rows = F.foodRows(crowd.concat([
  node(450, { shop: "convenience", name: "LateFar", opening_hours: "Mo-Su 06:00-24:00" }),
  node(1400, { amenity: "fuel", name: "AlwaysFar", opening_hours: "24/7" }),
]), LAT, LON, MO);
chk("...and the list is still nearest first after they are placed", rows.shops.every((p, i) => i === 0 || rows.shops[i - 1].metres <= p.metres));

const saturdayLate = [node(100, { shop: "kiosk", name: "K", opening_hours: "Mo-Fr 07:00-19:00; Sa 08:00-23:30" })];
chk("a row's mark is for the weekday it was asked for, not another one",
  F.foodRows(saturdayLate, LAT, LON, SA).shops[0].mark.late === true && F.foodRows(saturdayLate, LAT, LON, FR).shops[0].mark.late === false);

const eaters = [];
for (let i = 0; i < 8; i++) eaters.push(node(20 + i * 20, { amenity: "fast_food", name: "Eat" + i }, i * 0.0005));
chk("places to eat are capped at five", F.foodRows(eaters, LAT, LON, MO).eat.length === 5);

// ---- the card ----
const card = (tags, day = MO) => F.foodCardHTML(F.foodRows([node(100, tags)], LAT, LON, day).shops[0]);
chk("closed today shows the mark and the map's own text", /<b>closed today<\/b> &#183; Mo-Sa 08:00-20:00/.test(card({ shop: "kiosk", name: "K", opening_hours: "Mo-Sa 08:00-20:00" }, SU)) && !card({ shop: "kiosk", name: "K", opening_hours: "Mo-Sa 08:00-20:00" }, MO).includes("closed today"));
chk("no hours in the map is said as that", card({ shop: "kiosk", name: "K" }).includes("hours not in the map"));
chk("24/7 is shown as the mark", card({ shop: "kiosk", name: "K", opening_hours: "24/7" }).includes("<b>24/7</b>"));
chk("open late shows the mark, the time and the map's own text", /<b>open late &#183; till 24:00<\/b> &#183; Mo-Su 06:00-24:00/.test(card({ shop: "kiosk", name: "K", opening_hours: "Mo-Su 06:00-24:00" })));
const unreadCard = card({ shop: "kiosk", name: "K", opening_hours: "Mo-Fr 08:00-23:00; PH -1 day 07:30-17:00" });
chk("unreadable hours: the map's text is shown, with no mark", unreadCard.includes("PH -1 day") && !unreadCard.includes("<b>"), unreadCard);
chk("names and hours are escaped", card({ shop: "kiosk", name: "K <i>", opening_hours: "<x>" }).includes("K &lt;i&gt;") && !card({ shop: "kiosk", name: "K", opening_hours: "<x>" }).includes("<x>"));

// ---- the query ----
F.overpassFood(46.949, 7.439);
const q = captured[0]?.q || "";
chk("query asks for the four shop kinds within 500 m, nodes and ways", /node\(around:500,46\.949,7\.439\)\[shop~"\^\(supermarket\|convenience\|kiosk\|bakery\)\$"\]/.test(q) && /way\(around:500,46\.949,7\.439\)\[shop~/.test(q), q);
chk("query asks for gas stations within 1500 m", /node\(around:1500,46\.949,7\.439\)\[amenity=fuel\]/.test(q) && /way\(around:1500/.test(q));
chk("query asks for named places to eat within 300 m", /node\(around:300,46\.949,7\.439\)\[amenity~"\^\(fast_food\|restaurant\|cafe\)\$"\]\[name\]/.test(q));
chk("query has NO output cap (a cap keeps an arbitrary N, not the nearest N)", /out center;$/.test(q) && !/out center \d/.test(q), q.slice(-20));
chk("query cache key is namespaced", captured[0].key.startsWith("food:"));

// ---- the expander and its wiring ----
chk("no coordinate -> no expander", F.foodExpanderHTML(null) === "" && F.foodExpanderHTML({ name: "Bern" }) === "");
const html = F.foodExpanderHTML({ name: "Bern <b>", coordinate: { x: 46.949, y: 7.439 } });
chk("expander names the place, escaped, and wires loadFood with lat,lon", html.includes("Food &amp; shops near Bern &lt;b&gt;") && html.includes("loadFood(this,46.949,7.439)"), html);
chk("board render carries the expander", grab("loadBoard").includes("foodExpanderHTML(d.station)"));
chk("plain plan carries the expander", grab("plainPlan").includes("foodExpanderHTML("));
chk("smart settled render carries the expander", grab("renderSmart").includes("foodExpanderHTML("));
chk("a map outage un-loads the panel so 'tap again' can work, and is not said as 'nothing here'", grab("loadFood").includes('wrap.dataset.loaded=""') && grab("loadFood").includes("not the same as nothing being here"));
chk("the panel says holidays are not checked and unknown is not closed", grab("loadFood").includes("Public holidays are not checked") && grab("loadFood").includes("unknown, not closed"));
chk("help sheet explains the new control and both marks", /Food &amp; shops near/.test(src.slice(0, src.indexOf("<script>"))) && /open late/.test(src.slice(0, src.indexOf("<script>"))) && /closed today/.test(src.slice(0, src.indexOf("<script>"))), "no help row for a new visible control");

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
