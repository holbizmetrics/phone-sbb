# tools/osm: look things up in OpenStreetMap from the command line

Small scripts written on 2026-11-29 and 2026-11-30 while building and checking the
*Food & shops near* panel. They are not part of the app. They ask the same two free
services the app uses: transport.opendata.ch for a stop's coordinates, and the public
Overpass servers for OpenStreetMap data.

| Script | What it answers | Example |
|---|---|---|
| `food_around_stop.py` | Everything to eat or buy food at around a stop, nearest first | `python food_around_stop.py "Rümlang, Bäuler" 1000` |
| `nearest_by_name.py` | The nearest places of one name or brand around a stop | `python nearest_by_name.py "Kloten, zum Wilden Mann" "Subway" 8000` |
| `food_real_run.mjs` | What the app's own *Food & shops near* code shows for a coordinate today, on live data | `node --import ./with_ua.mjs food_real_run.mjs ../../app.js 47.3779 8.5403 "Zürich HB"` |
| `name_real_run.mjs` | What the app's own *Find nearest* code returns for a name around a coordinate, on live data | `node --import ./with_ua.mjs name_real_run.mjs ../../app.js 47.453545 8.580196 "Subway"` |

`with_ua.mjs` gives Node a client name. The public Overpass servers refuse Node's default
one (406 or 429); a browser sends its own, so the app itself is not affected.

## Read the output with these in mind

- **Distances are straight lines** from the stop, not walking or travel distances.
- **Hours are what the map lists.** They can be out of date. On 2026-11-29 the map said a
  Subway in Rümlang closed at 22:00 on Sundays while its own listing said 23:30.
- **A place is found by its tags.** A Domino's 430 m from a stop was tagged only as
  "restaurant" with no cuisine, so a fast-food search missed it and only the name search
  found it.
- **A failed server is not "nothing found".** The scripts say `NO MIRROR ANSWERED` and exit
  with code 2 in that case. The public servers were slow or failing for hours on both days.
- The radius is the last argument, in metres. Large name searches are heavy for a shared
  free service: keep them occasional.

`nearest_by_name.py` is the data half of ROADMAP entry T18 (nearest place by name, with
the connection).
