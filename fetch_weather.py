# %%
import ephem
from datetime import datetime, timedelta
import math
import json
import requests
import numpy as np
from zoneinfo import ZoneInfo

start_lat = 43.221708
start_long = -80.649445

end_lat = 44.375833
end_long = -78.282458

center_lat = 43.7987705
center_long = -79.4659515


#Get time it gets dark out
obs = ephem.Observer()
obs.lat, obs.lon, obs.horizon = str(center_lat), str(center_long), '-18'
obs.date = datetime.now(ZoneInfo("America/Toronto")).replace(hour=12, minute=0, second=0, microsecond=0)
dusk_time = ephem.localtime(obs.next_setting(ephem.Sun(), use_center=True))


#Get cloud cover and visibility per weather region and store in weather.json
start_time = dusk_time.replace(minute=0, second=0, microsecond=0) - timedelta(hours=dusk_time.minute // 30)
start_time = start_time.strftime("%Y-%m-%dT%H:00")

with open("weather_points.json", "r") as f:
    weather_points = json.load(f)

open_meteo_endpoint = "https://api.open-meteo.com/v1/forecast"

params = {
    "latitude": ",".join(
        str(weather_points[idx]['lat']) for idx in weather_points
    ),
    "longitude": ",".join(
        str(weather_points[idx]['long']) for idx in weather_points
    ),
    "hourly": "cloud_cover,visibility",
    "forecast_days": 2,
    "timezone": "America/Toronto"
}

response = requests.get(open_meteo_endpoint, params=params, timeout=30)
response.raise_for_status()

response = response.json()

all_times = response[0]['hourly']["time"]
start_idx = all_times.index(start_time)
end_idx = start_idx + 9

points = {}

for w_id, data in zip(weather_points, response):
    cloud_cover = data['hourly']['cloud_cover'][start_idx:end_idx]
    visibility = data['hourly']['visibility'][start_idx:end_idx]

    point_data = {"cloud_cover": cloud_cover,
                  "visibility": visibility}
    points[w_id] = point_data

with open("weather.json", "w") as f:
    json.dump({"hours": all_times[start_idx:end_idx], "points":points}, f, indent=4)
