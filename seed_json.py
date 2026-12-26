# %%
import requests
import json
import math
import time


start_lat = 43.221708
start_long = -80.649445

end_lat = 44.375833
end_long = -78.282458

delta_lat = 0.044389
delta_long = 0.062289

regions = {}

point = 0

# %%
for row in range(26):
    for col in range(38):
        lat_min = start_lat + row*delta_lat
        lat_max = lat_min + delta_lat

        long_min = start_long + col*delta_long
        long_max = long_min + delta_long

        center_long = (long_min + long_max) / 2
        center_lat = (lat_min + lat_max) / 2

        data = {"lat_min": round(lat_min, 6), "lat_max": round(lat_max, 6),
                  "long_min": round(long_min, 6), "long_max": round(long_max, 6),
                  "center_long": round(center_long, 6), "center_lat": round(center_lat, 6)}

        

        regions[point] = data
        point += 1

with open("elevations.json", "w") as f:
    json.dump(regions, f, indent=4)

# %%
with open("elevations.json", "r") as in_file:
    regions = json.load(in_file)

keys = list(regions.keys())

api_endpoint = "https://api.open-meteo.com/v1/elevation"

for i in range(0, len(keys), 100):
    chunk_keys = keys[i : i + 100]
    lats = ""
    longs = ""
    for chunk in chunk_keys:
        lats += f",{regions[chunk]["center_lat"]}"
        longs += f",{regions[chunk]["center_long"]}"

    lat_string = lats[1:]
    long_string = longs[1:]

    params = {
        "latitude": lat_string,
        "longitude": long_string
    }

    response = requests.get(api_endpoint, params=params)

    elevations = response.json()["elevation"]

    for key, elevation in zip(chunk_keys, elevations):
        regions[key]["elevation"] = elevation

    time.sleep(30)

with open("elevations.json", "w") as out_file:
    json.dump(regions, out_file, indent=4)    


# %%
with open("elevations.json", "r") as in_file:
    regions = json.load(in_file)

for region in regions:
    lat = regions[region]["center_lat"]
    elevation = regions[region]["elevation"]

    if lat < 43.95 and elevation <= 74:
        regions[region]["land"] = False
    else:
        regions[region]["land"] = True

with open("elevations.json", "w") as out_file:
    json.dump(regions, out_file, indent=4)

# %%
OVERPASS_URL = "https://overpass-api.de/api/interpreter"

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
    OVERPASS_URL,
    data={"data": query},
    headers=headers,
    timeout=30,
)
response.raise_for_status()
raw_elements = response.json()["elements"]

places = []
for element in raw_elements:
    tags = element.get("tags", {})
    if "name" not in tags or "place" not in tags:
        continue

    raw_pop = tags.get("population")
    population = int(raw_pop) if raw_pop and raw_pop.isdigit() else None

    places.append({
        "id": element["id"],
        "name": tags["name"],
        "lat": element["lat"],
        "lon": element["lon"],
        "place": tags["place"],
        "population": population,
    })

with open("places.json", "w") as f:
    json.dump(places, f, indent=4)
    
# %%
with open("places.json", "r") as f:
    places = json.load(f)

