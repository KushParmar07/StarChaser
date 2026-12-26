import numpy as np
import json
import math

with open("regions.json", "r") as f:
    regions = json.load(f)

land_regions = [region for region in regions if regions[region]["land"]]

light_scores = np.array([regions[region]["light_score"] for region in land_regions])
elevations = np.array([regions[region]["elevation"] for region in land_regions])

light_scores = np.log(light_scores)


light_scores = (light_scores - min(light_scores)) / (max(light_scores) - min(light_scores))
elevations = (elevations - min(elevations)) / (max(elevations) - min(elevations))

X = np.column_stack((np.transpose(light_scores), np.transpose(elevations)))

perfect_conditions = np.array([0, 1])

Weights = np.diag([.85, .15])

U = X - perfect_conditions

d = np.sqrt(np.sum((U @ Weights) * U, axis=1))
d = 1 - d #making normalized for heatmap

scored_regions = {}
for key, score in zip(land_regions, d):
    r = regions[key]
    scored_regions[key] = {
        "lat_min": r["lat_min"],
        "lat_max": r["lat_max"],
        "long_min": r["long_min"],
        "long_max": r["long_max"],
        "overall_score": float(score),
    }

with open("scored_regions.json", "w") as f:
    json.dump(scored_regions, f, indent=4)
