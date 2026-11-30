"""Find the nearest places of one name/brand around a Swiss stop, from OpenStreetMap.
Usage: python nearest_by_name.py "<stop name>" "<place name>" [radius_m]"""
import json
import math
import sys
import urllib.parse
import urllib.request

sys.stdout.reconfigure(encoding="utf-8", errors="replace")
stop_query, place_name = sys.argv[1], sys.argv[2]
radius_m = int(sys.argv[3]) if len(sys.argv) > 3 else 8000
CLIENT = {"User-Agent": "osm-coverage-probe/1.0"}
MIRRORS = ["https://overpass-api.de/api/interpreter", "https://overpass.kumi.systems/api/interpreter"]


def get_json(url, data=None, timeout=90):
    request = urllib.request.Request(url, data=data, headers=CLIENT)
    with urllib.request.urlopen(request, timeout=timeout) as response:
        return json.load(response)


def metres_between(lat1, lon1, lat2, lon2):
    to_rad = math.radians
    a = math.sin(to_rad(lat2 - lat1) / 2) ** 2 + math.cos(to_rad(lat1)) * math.cos(to_rad(lat2)) * math.sin(to_rad(lon2 - lon1) / 2) ** 2
    return 6371000 * 2 * math.asin(math.sqrt(a))


stations = get_json("https://transport.opendata.ch/v1/locations?type=station&query=" + urllib.parse.quote(stop_query))["stations"]
stop = next(s for s in stations if s.get("coordinate", {}).get("x"))
stop_lat, stop_lon = stop["coordinate"]["x"], stop["coordinate"]["y"]
print(f'stop: {stop["name"]}  ({stop_lat}, {stop_lon})')

safe_name = place_name.replace('"', "")
query = (
    f"[out:json][timeout:60];("
    f'nwr(around:{radius_m},{stop_lat},{stop_lon})[name~"^{safe_name}",i];'
    f'nwr(around:{radius_m},{stop_lat},{stop_lon})[brand~"^{safe_name}",i];'
    f");out center tags;"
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
    print("NO MIRROR ANSWERED: this is an outage, not 'none found'")
    sys.exit(2)

places = []
for element in elements:
    tags = element.get("tags", {})
    lat = element.get("lat") or element.get("center", {}).get("lat")
    lon = element.get("lon") or element.get("center", {}).get("lon")
    if lat is None:
        continue
    kind = tags.get("amenity") or tags.get("shop") or tags.get("railway") or tags.get("highway") or "?"
    places.append((metres_between(stop_lat, stop_lon, lat, lon), tags.get("name", "?"), kind, tags.get("addr:street", ""), tags.get("addr:city", ""), tags.get("opening_hours", "(no hours)"), lat, lon))
places.sort()
print(f"found {len(places)} within {radius_m} m (showing up to 8, nearest first)")
for metres, name, kind, street, city, hours, lat, lon in places[:8]:
    print(f"  {metres/1000:5.2f} km  {name} [{kind}]  {street} {city}  | {hours[:60]} | {lat:.5f},{lon:.5f}")
