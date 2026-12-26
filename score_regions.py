import numpy as np
import json

def interpolate_weather(region_lat, region_long, weather_points, weather_data, h, power=3):
    weights = []
    clouds = []
    visibilities = []

    cos_lat = np.cos(np.radians(region_lat))

    for w_id, coords in weather_points.items():
        diff_lat = coords["lat"] - region_lat
        diff_long = (coords["long"] - region_long) * cos_lat
        dist = np.sqrt(diff_lat**2 + diff_long**2)

        if dist < 1e-8:
            return (
                weather_data["points"][w_id]["cloud_cover"][h],
                weather_data["points"][w_id]["visibility"][h]
            )

        weights.append(1 / (dist**power))
        clouds.append(weather_data["points"][w_id]["cloud_cover"][h])
        visibilities.append(weather_data["points"][w_id]["visibility"][h])

    weights = np.array(weights)
    weights = weights / weights.sum()

    interp_cloud = float(np.dot(weights, clouds))
    interp_vis = float(np.dot(weights, visibilities))

    return interp_cloud, interp_vis

def get_scores(interpolate_weather):
    with open("regions.json", "r") as f:
        regions = json.load(f)

    with open("weather.json", "r") as f:
        weather = json.load(f)

    with open("weather_points.json", "r") as f:
        weather_points = json.load(f)

    land_regions = [region for region in regions if regions[region]["land"]]

    light_scores = np.array([regions[region]["light_score"] for region in land_regions])
    elevations = np.array([regions[region]["elevation"] for region in land_regions])

    light_scores = np.log(light_scores)
    light_scores = (light_scores - min(light_scores)) / (max(light_scores) - min(light_scores))
    elevations = (elevations - min(elevations)) / (max(elevations) - min(elevations))

    perfect_conditions = np.array([0, 1, 0, 1])
    Weights = np.diag([0.35, 0.05, 0.45, 0.15])

    scored_regions = {}
    for key in land_regions:
        r = regions[key]
        scored_regions[key] = {
        "lat_min": r["lat_min"],
        "lat_max": r["lat_max"],
        "long_min": r["long_min"],
        "long_max": r["long_max"],
        "scores": []
    }

    for h in range(len(weather["hours"])):
        raw_clouds = []
        raw_vis = []

        for r in land_regions:
            c, v = interpolate_weather(
            regions[r]["center_lat"],
            regions[r]["center_long"],
            weather_points,
            weather,
            h,
            power=3,
        )
            raw_clouds.append(c)
            raw_vis.append(v)

        cloud_cover = np.array(raw_clouds) / 100.0
        visibility = np.clip(np.array(raw_vis) / 20000.0, 0.0, 1.0)
    
        X = np.column_stack((np.transpose(light_scores), np.transpose(elevations), np.transpose(cloud_cover), np.transpose(visibility)))
        U = X - perfect_conditions
        d = 1 - np.sqrt(np.sum((U @ Weights) * U, axis=1)) 


        for key, score in zip(land_regions, d):
            scored_regions[key]["scores"].append(float(score))

    return weather,scored_regions

if __name__ == "__main__":
    weather, scored_regions = get_scores(interpolate_weather)
    with open("scored_regions.json", "w") as f:
        json.dump({"hours": weather["hours"], "regions": scored_regions}, f, indent=4)