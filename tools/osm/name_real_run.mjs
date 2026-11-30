// One REAL run of the app's own "nearest place by name" code on live data.
// Usage: node --import ./with_ua.mjs name_real_run.mjs <path-to-app.js> <lat> <lon> "<name>"
import fs from "fs";

const [appPath, latText, lonText, typed] = process.argv.slice(2);
const src = fs.readFileSync(appPath, "utf8").replace(/\r\n/g, "\n");

const grab = (name) => {
  const at = src.indexOf("function " + name + "(");
  if (at < 0) throw new Error("function not found: " + name);
  let depth = 0, started = false;
  for (let k = at; k < src.length; k++) {
    if (src[k] === "{") { depth++; started = true; }
    else if (src[k] === "}") { depth--; if (started && depth === 0) return src.slice(at, k + 1); }
  }
  throw new Error("unbalanced: " + name);
};
const line = (pattern) => { const m = pattern.exec(src); if (!m) throw new Error("not found: " + pattern); return m[0]; };

const app = new Function(`
  const CP=c=>String.fromCodePoint(c);
  ${line(/^const OVERPASS_HOSTS[\s\S]*?;$/m)}
  ${line(/^(?:const|let) overpassCache.*$/m)}
  ${line(/^const FOOD_SHOP_M=.*$/m)}
  ${line(/^const LATE_AFTER_MIN=.*$/m)}
  ${line(/^const OH_DAYS=.*$/m)}
  ${line(/^const NAME_SEARCH_M=.*$/m)}
  ${line(/^const NAME_SKIP_AMENITY=.*$/m)}
  ${grab("haversineKm")}
  ${grab("overpassQuery")}
  ${grab("foodType")}
  ${grab("hoursRules")}
  ${grab("hoursOnDay")}
  ${grab("hoursMark")}
  ${grab("nameSearchPattern")}
  ${grab("overpassNamed")}
  ${grab("namedRows")}
  return { nameSearchPattern, overpassNamed, namedRows };
`)();

const pattern = app.nameSearchPattern(typed);
if (!pattern) { console.log("too short to search: " + JSON.stringify(typed)); process.exit(1); }
const started = Date.now();
const elements = await app.overpassNamed(+latText, +lonText, pattern);
if (elements === null) { console.log(`"${typed}": NO MIRROR ANSWERED (outage, not a result)`); process.exit(2); }
const found = app.namedRows(elements, +latText, +lonText, new Date().getDay());
console.log(`"${typed}" (pattern ${JSON.stringify(pattern)}): elements=${elements.length} matched=${found.total} seconds=${((Date.now() - started) / 1000).toFixed(1)}`);
for (const p of found.top) {
  const mark = p.mark.always ? "[24/7]" : p.mark.late ? "[late till " + p.mark.till + "]" : p.mark.closed ? "[CLOSED TODAY]" : "";
  console.log(`  ${(p.metres / 1000).toFixed(2)} km  ${p.name.slice(0, 30).padEnd(30)} ${p.kind.padEnd(18)} ${mark} ${p.hours ? p.hours.slice(0, 60) : "(no hours)"}`);
}
