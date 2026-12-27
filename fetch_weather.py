import ephem
from datetime import datetime, timedelta
import json
import requests
from zoneinfo import ZoneInfo
from constants import CENTER_LAT, CENTER_LONG
import time

# Helper function to retry fetch if it fails
def fetch_with_retry(url, params=None, retries=3, delay=5, timeout=30):
    for attempt in range(1, retries + 1):
        try:
            res = requests.get(url, params=params, timeout=timeout)
            res.raise_for_status()
            return res.json()
        except requests.RequestException as e:
            print(f"Attempt {attempt}/{retries} failed: {e}")
            if attempt == retries:
                raise
            time.sleep(delay)
    raise RuntimeError(f"Failed to fetch {url} after {retries} attempts")

# Gets time sun is 18 degrees bellow horizon
def get_sundown():
    #Get time it gets dark out
    obs = ephem.Observer()
    obs.lat, obs.lon, obs.horizon = str(CENTER_LAT), str(CENTER_LONG), '-18'
    tz = ZoneInfo("America/Toronto")
    now_toronto = datetime.now(tz)
    anchor = now_toronto.replace(hour=12, minute=0, second=0, microsecond=0)
    if now_toronto.hour < 6:
        anchor -= timedelta(days=1)

    obs.date = anchor.astimezone(ZoneInfo("UTC"))
    dusk_time = ephem.to_timezone(
        obs.next_setting(ephem.Sun(), use_center=True),
        tz,
    )
    return dusk_time

# Gets weather data for each anchor point
def get_weather(dusk_time):
    #Get cloud cover and visibility per weather region and store in weather.json
    start_time = dusk_time.replace(minute=0, second=0, microsecond=0)
    if dusk_time.minute > 0 or dusk_time.second > 0:
        start_time += timedelta(hours=1)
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
    "timezone": "America/Toronto",
    "past_days": 1
}

    response = fetch_with_retry(open_meteo_endpoint, params=params)


    all_times = response[0]['hourly']["time"]
    start_idx = all_times.index(start_time)
    end_idx = start_idx + 8

    points = {}

    for w_id, data in zip(weather_points, response):
        cloud_cover = data['hourly']['cloud_cover'][start_idx:end_idx]
        visibility = data['hourly']['visibility'][start_idx:end_idx]

        point_data = {"cloud_cover": cloud_cover,
                  "visibility": visibility}
        points[w_id] = point_data
    return all_times,start_idx,end_idx,points

if __name__ == "__main__":
    dusk_time = get_sundown()
    all_times, start_idx, end_idx, points = get_weather(dusk_time)

    with open("weather.json", "w") as f:
        json.dump({"hours": all_times[start_idx:end_idx], "points":points}, f, indent=4)
