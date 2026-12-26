import json
import math
import time
import numpy as np
import requests

start_lat = 43.221708
start_long = -80.649445

end_lat = 44.375833
end_long = -78.282458

delta_lat = 0.044389
delta_long = 0.062289

# Adds all region coordinates to regions
regions = {}
point = 0
for row in range(26):
    for col in range(38):
        lat_min = start_lat + row * delta_lat
        lat_max = lat_min + delta_lat

        long_min = start_long + col * delta_long
        long_max = long_min + delta_long

        center_long = (long_min + long_max) / 2
        center_lat = (lat_min + lat_max) / 2

        regions[point] = {
            "lat_min": round(lat_min, 6),
            "lat_max": round(lat_max, 6),
            "long_min": round(long_min, 6),
            "long_max": round(long_max, 6),
            "center_long": round(center_long, 6),
            "center_lat": round(center_lat, 6),
        }
        point += 1

# Gets elevation per region
keys = list(regions.keys())
open_meteo_endpoint = "https://api.open-meteo.com/v1/elevation"
for i in range(0, len(keys), 100):
    chunk_keys = keys[i : i + 100]

    params = {
        "latitude": ",".join(
            str(regions[key]["center_lat"]) for key in chunk_keys
        ),
        "longitude": ",".join(
            str(regions[key]["center_long"]) for key in chunk_keys
        ),
    }

    response = requests.get(open_meteo_endpoint, params=params, timeout=30)
    response.raise_for_status()

    elevations = response.json()["elevation"]

    for key, elevation in zip(chunk_keys, elevations):
        regions[key]["elevation"] = elevation

    time.sleep(30)

# Checks if region is in lake or is land
for region in regions.values():
    region["land"] = not (
        region["center_lat"] < 43.95 and region["elevation"] <= 74
    )

# Queries bounding box to get all keypoints (places)
overpass_endpoint = "https://overpass-api.de/api/interpreter"
query = f"""
[out:json][timeout:25];
node["place"~"^(city|town|village)$"]({start_lat - 0.5}, {start_long - 0.5}, {end_lat + 0.5}, {end_long + 0.5});
out;
"""

headers = {
    "User-Agent": "StarChaser-Stargazing-App/1.0",
    "Accept": "application/json",
}

response = requests.post(
    overpass_endpoint,
    data={"data": query},
    headers=headers,
    timeout=30,
)
response.raise_for_status()
raw_elements = response.json()["elements"]

places = []
max_pop = 2731571  # Toronto population
wanted_tags = ["city", "town", "village"]

for element in raw_elements:
    tags = element.get("tags", {})
    if (
        "name" not in tags
        or "place" not in tags
        or tags["place"] not in wanted_tags
    ):
        continue

    raw_pop = tags.get("population")

    if not (raw_pop and raw_pop.isdigit()):
        if tags["place"] == "city":
            population = 135000
        elif tags["place"] == "town":
            population = 25000
        else:
            population = 1000
    else:
        population = int(raw_pop)

    places.append(
        {
            "id": element["id"],
            "name": tags["name"],
            "lat": element["lat"],
            "lon": element["lon"],
            "place": tags["place"],
            "population": population,
            "peak_light": 10 * math.sqrt(population / max_pop),
            "radius_km": math.sqrt(population)* 0.005,
        }
    )

# Stores all places to json
with open("places.json", "w") as f:
    json.dump(places, f, indent=4)

# Distance helper function, calculates equirectangular distance
def distance(lat_start, long_start, lat_end, long_end):
    phi1, lam1 = math.radians(lat_start), math.radians(long_start)
    phi2, lam2 = math.radians(lat_end), math.radians(long_end)

    d_lam = lam2 - lam1
    d_lam = (d_lam + math.pi) % (2 * math.pi) - math.pi

    x = d_lam * math.cos((phi1 + phi2) / 2)
    y = phi1 - phi2

    return 6371 * math.hypot(x, y)

# Calculates light score per region
local_peaks = {"city": 6, "town": 3, "village": 1}
local_radii = {"city": 4, "town": 2, "village": 1.5}

for region in regions.values():
    if not region["land"]:
        continue

    total_light = 0
    reg_lat = region["center_lat"]
    reg_long = region["center_long"]

    for place in places:
        dist = distance(reg_lat, reg_long, place["lat"], place["lon"])
        peak_light = place["peak_light"]
        radius = place["radius_km"]

        regional_glow = peak_light * (
            radius / math.sqrt(dist**2 + radius**2)
        ) ** 2.5

        local_peak = local_peaks[place["place"]]
        local_radius = local_radii[place["place"]]
        local_glow = local_peak * math.exp(-(dist / local_radius) ** 2)

        total_light += local_glow + regional_glow

    region["light_score"] = total_light


#Get all weather anchor points
w_lats = np.linspace(start_lat, end_lat, 5)
w_longs = np.linspace(start_long, end_long, 8)

weather_points = {}
i = 0
for lat in w_lats:
    for long in w_longs:
        weather_points[f"w_{i}"] = {"lat": float(lat), "long": float(long)}
        i += 1

#Link each region to its closest weather anchor point, add weather points to json
used_weather_ids = set()

for r_id, info in regions.items():
    if not info["land"]:
        continue
    r_lat, r_long = info["center_lat"], info["center_long"]

    closest_w_id = min(
        weather_points.keys(),
        key=lambda wid: (weather_points[wid]["lat"] - r_lat) ** 2
        + ((weather_points[wid]["long"] - r_long) * np.cos(np.radians(r_lat))) ** 2, #using lambda function to calculate min squared distance of keys to region
    )

    regions[r_id]["weather_id"] = closest_w_id
    used_weather_ids.add(closest_w_id)

#Stores all regions to json
with open("regions.json", "w") as f:
    json.dump(regions, f, indent=4)


active_weather_points = {
    wid: coords for wid, coords in weather_points.items() if wid in used_weather_ids #truncate any weather ids that aren't associatd with land region
}
with open("weather_points.json", "w") as f:
    json.dump(active_weather_points, f, indent=4)