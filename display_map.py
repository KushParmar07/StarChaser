#%%
import json
import folium
import branca.colormap as cm
import math

start_lat = 43.221708
start_long = -80.649445
end_lat = 44.375833
end_long = -78.282458

center_lat = 43.7987705
center_long = -79.4659515

m = folium.Map(location=[center_lat, center_long], zoom_start=8)

bounds = [[start_lat, start_long], [end_lat, end_long]]
folium.Rectangle(
    bounds=bounds,
    color="blue",
    weight=2,
    fill=False,
).add_to(m)

m.fit_bounds(bounds)

#%%
with open("elevations.json", "r") as f:
    regions = json.load(f)

log_scores = [math.log(r["light_score"]) for r in regions.values() if r["land"]]
min_light, max_light = min(log_scores), max(log_scores)

lightmap = cm.LinearColormap(
    colors=["#0d0826", "#4b0c6b", "#a52c60", "#ed6925", "#f7d13d"],
    vmin=min_light,
    vmax=max_light,
    caption="Light Pollution",
)
lightmap.add_to(m)

land_elevs = [r["elevation"] for r in regions.values() if r["land"]]
min_elev, max_elev = min(land_elevs), max(land_elevs)

colormap = cm.LinearColormap(
    colors=["#2c3e50", "#2980b9", "#27ae60", "#f1c40f", "#e74c3c"],
    vmin=min_elev,
    vmax=max_elev,
    caption="Elevation (m)"
)
colormap.add_to(m)



fg_mask = folium.FeatureGroup(name="Lake Mask", show=False)
fg_elev = folium.FeatureGroup(name="Elevation", show=False)
fg_labels = folium.FeatureGroup(name="Region IDs", show=False)
fg_light = folium.FeatureGroup(name="Light Levels", show=True)


for region, info in regions.items():
    rect_bounds = [
        [info["lat_min"], info["long_min"]],
        [info["lat_max"], info["long_max"]],
    ]
    center = [info["center_lat"], info["center_long"]]
    is_land = info["land"]
    elev = info["elevation"]
    tooltip_text = f"ID: {region} | Elev: {elev} m | Land: {is_land}"

    folium.Rectangle(
        bounds=rect_bounds,
        color="green" if is_land else "red",
        weight=1,
        fill=True,
        fill_color="green" if is_land else "red",
        fill_opacity=0.35,
        tooltip=tooltip_text,
    ).add_to(fg_mask)

    folium.Rectangle(
        bounds=rect_bounds,
        color="#333333" if is_land else "#888888",
        weight=0.5,
        fill=True,
        fill_color=colormap(elev) if is_land else "#999999",
        fill_opacity=0.65 if is_land else 0.15,
        tooltip=tooltip_text,
    ).add_to(fg_elev)

    if is_land:
        raw_light = info['light_score']
        color_val = lightmap(math.log(raw_light))
        tooltip = f"ID: {region} | Light: {raw_light:.4f} | Elev: {info['elevation']} m"
    else:
        color_val = "#999999"
        tooltip = f"ID: {region} | Lake"

    folium.Rectangle(
        bounds=rect_bounds,
        color="#222222" if is_land else "#888888",
        weight=0.2,
        fill=True,
        fill_color=color_val,
        fill_opacity=0.65 if is_land else 0.15,
        tooltip=tooltip,
    ).add_to(fg_light)

    folium.Marker(
        location=center,
        icon=folium.DivIcon(
            icon_size=(0, 0),
            icon_anchor=(0, 0),
            html=f"""
                <div style="
                    transform: translate(-50%, -50%);
                    font-size: 11px;
                    font-weight: bold;
                    color: #003366;
                    white-space: nowrap;
                    text-align: center;
                    pointer-events: none;
                ">
                    {region}
                </div>
            """,
        ),
    ).add_to(fg_labels)

fg_mask.add_to(m)
fg_elev.add_to(m)
fg_labels.add_to(m)
fg_light.add_to(m)


# %%
with open("places.json", "r") as f:
    places = json.load(f)

fg_city = folium.FeatureGroup(name="Cities", show=False)
fg_town = folium.FeatureGroup(name="Towns", show=False)
fg_village = folium.FeatureGroup(name="Villages", show=False)

for place in places:
    marker = folium.Circle(
        location = [place['lat'], place['lon']],
        radius = place['radius_km']/1000,
        color = "crimson",
        weight = 3,
        fill = True,
        fill_opacity = 0.5,
        popup = f"{place['name']}\nPop: {place['population']}"
    )

    match place['place']:
        case 'city':
            marker.add_to(fg_city)
        case 'town':
            marker.add_to(fg_town)
        case 'village':
            marker.add_to(fg_village)

fg_city.add_to(m)
fg_town.add_to(m)
fg_village.add_to(m)

# %%
folium.LayerControl(collapsed=False).add_to(m)
m # type: ignore
# %%
