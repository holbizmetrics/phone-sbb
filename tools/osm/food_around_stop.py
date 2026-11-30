"""Everything to eat or buy food at around a Swiss stop, from OpenStreetMap.
Usage: python food_around_stop.py "<stop name>" [radius_m]"""
import json
import math
import sys
import urllib.parse
import urllib.request

sys.stdout.reconfigure(encoding="utf-8", errors="replace")
stop_query = sys.argv[1]
radius_m = int(sys.argv[2]) if len(sys.argv) > 2 else 1000
CLIENT = {"User-Agent": "osm-coverage-probe/1.0"}
MIRRORS = ["https://overpass-api.de/api/interpreter", "https://overpass.kumi.systems/api/interpreter"]


def get_json(url, data=None):
    request = urllib.request.Request(url, data=data, headers=CLIENT)
    with urllib.request.urlopen(request, timeout=90) as response:
        return json.load(response)


def metres_between(lat1, lon1, lat2, lon2):
    to_rad = math.radians
    a = math.sin(to_rad(lat2 - lat1) / 2) ** 2 + math.cos(to_rad(lat1)) * math.cos(to_rad(lat2)) * math.sin(to_rad(lon2 - lon1) / 2) ** 2
    return 6371000 * 2 * math.asin(math.sqrt(a))


stations = get_json("https://transport.opendata.ch/v1/locations?type=station&query=" + urllib.parse.quote(stop_query))["stations"]
print("stops the timetable offers for that name:", "; ".join(s["name"] for s in stations[:6] if s.get("name")))
stop = next(s for s in stations if s.get("coordinate", {}).get("x"))
stop_lat, stop_lon = stop["coordinate"]["x"], stop["coordinate"]["y"]
print(f'using: {stop["name"]}  ({stop_lat}, {stop_lon})')

around = f"(around:{radius_m},{stop_lat},{stop_lon})"
query = (
    "[out:json][timeout:60];("
    f'nwr{around}[amenity~"^(fast_food|restaurant|cafe|pub|bar)$"];'
    f'nwr{around}[shop~"^(supermarket|convenience|kiosk|bakery|butcher|deli)$"];'
    f"nwr{around}[amenity=fuel];"
    ");out center tags;"
)
elements = None
for mirror in MIRRORS:
    try:
        elements = get_json(mirror, data=urllib.parse.urlencode({"data": query}).encode())["elements"]
        print("answered by:", mirror)
        break
    except Exception as error:
        print("mirror failed:", mirror, type(error).__name__, error)
if elements is None:
    print("NO MIRROR ANSWERED: an outage, not 'none found'")
    sys.exit(2)

rows = []
for element in elements:
    tags = element.get("tags", {})
    lat = element.get("lat") or element.get("center", {}).get("lat")
    lon = element.get("lon") or element.get("center", {}).get("lon")
    if lat is None:
        continue
    kind = tags.get("amenity") or ("shop:" + tags.get("shop", "?"))
    address = " ".join(part for part in (tags.get("addr:street", ""), tags.get("addr:housenumber", "")) if part)
    rows.append((metres_between(stop_lat, stop_lon, lat, lon), tags.get("name") or tags.get("brand") or "(no name)", kind, tags.get("cuisine", "-"), address, tags.get("opening_hours", "(no hours)")))
rows.sort()
print(f"found {len(rows)} within {radius_m} m (nearest first)")
for metres, name, kind, cuisine, address, hours in rows:
    print(f"{metres:5.0f} m | {name[:28]:28s} | {kind:16s} | {cuisine[:20]:20s} | {address[:24]:24s} | {hours[:70]}")
