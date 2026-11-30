// One REAL run: the app's own functions, the app's own Overpass client and mirrors, live data.
// Usage: node food_real_run.mjs <path-to-app.js> <lat> <lon> <label>
import fs from "fs";

const [appPath, latText, lonText, label] = process.argv.slice(2);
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
  ${grab("haversineKm")}
  ${grab("overpassQuery")}
  ${grab("overpassFood")}
  ${grab("foodType")}
  ${grab("hoursRules")}
  ${grab("hoursOnDay")}
  ${grab("hoursMark")}
  ${grab("foodRows")}
  return { overpassFood, foodRows, hoursRules };
`)();

const weekday = new Date().getDay();
const started = Date.now();
const elements = await app.overpassFood(+latText, +lonText);
if (elements === null) { console.log(label + ": NO MIRROR ANSWERED (outage, not a result)"); process.exit(2); }
const withHours = elements.filter(e => e.tags && e.tags.opening_hours);
const readable = withHours.filter(e => app.hoursRules(e.tags.opening_hours) !== null);
console.log(`${label}: elements=${elements.length} bytes~${JSON.stringify(elements).length} seconds=${((Date.now() - started) / 1000).toFixed(1)} weekday=${weekday}`);
console.log(`  with hours=${withHours.length}  readable by the parser=${readable.length}  not readable=${withHours.length - readable.length}`);
const unreadable = withHours.filter(e => app.hoursRules(e.tags.opening_hours) === null).slice(0, 4);
for (const e of unreadable) console.log("  not readable e.g.: " + e.tags.opening_hours.slice(0, 90));
const rows = app.foodRows(elements, +latText, +lonText, weekday);
const show = (p) => console.log(`  ${String(p.metres).padStart(4)} m  ${p.type.l.padEnd(22)} ${p.name.slice(0, 28).padEnd(28)} ${p.mark.always ? "[24/7]" : p.mark.late ? "[late till " + p.mark.till + "]" : p.mark.closed ? "[CLOSED TODAY]" : ""} ${p.hours ? p.hours.slice(0, 50) : "(no hours)"}`);
console.log(" SHOPS"); rows.shops.forEach(show);
console.log(" EAT"); rows.eat.forEach(show);
