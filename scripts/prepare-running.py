"""Prepare the G/D/C subset of a chinese-railway-gtfs release for the atlas."""

import argparse
import csv
import io
import itertools
import json
import re
import zipfile
from collections import defaultdict
from datetime import datetime
from pathlib import Path


def rows(archive, name):
    with archive.open(name + ".txt") as stream:
        yield from csv.DictReader(io.TextIOWrapper(stream, encoding="utf-8-sig"))


def civil_date(value):
    return datetime.strptime(value, "%Y%m%d").date()


def minute(value):
    hours, minutes, seconds = map(int, value.split(":"))
    if seconds:
        raise ValueError("The timetable uses sub-minute stops")
    return hours * 60 + minutes


def distance2(a, b):
    return ((a[0] - b[0]) * .82) ** 2 + (a[1] - b[1]) ** 2


def simplify(points):
    """Ramer–Douglas–Peucker in millidegrees, retaining both station endpoints."""
    keep = {0, len(points) - 1}
    pending = [(0, len(points) - 1)]
    while pending:
        first, last = pending.pop()
        x, y = points[first]
        dx, dy = (points[last][0] - x) * .82, points[last][1] - y
        length2 = dx * dx + dy * dy
        worst, split = 5 ** 2, None
        for i in range(first + 1, last):
            px, py = (points[i][0] - x) * .82, points[i][1] - y
            u = max(0, min(1, (px * dx + py * dy) / length2)) if length2 else 0
            error = (px - u * dx) ** 2 + (py - u * dy) ** 2
            if error > worst:
                worst, split = error, i
        if split is not None:
            keep.add(split)
            pending.extend(((first, split), (split, last)))
    return tuple(points[i] for i in sorted(keep))


def prepare(archive):
    meta = next(rows(archive, "feed_info"))
    start = civil_date(meta["feed_start_date"])
    end = civil_date(meta["feed_end_date"])
    trips = {t["trip_id"]: t for t in rows(archive, "trips")
             if re.fullmatch(r"[GDC]\d+", t["trip_short_name"])}
    stop_times = defaultdict(list)
    for r in rows(archive, "stop_times"):
        if r["trip_id"] in trips:
            stop_times[r["trip_id"]].append((int(r["stop_sequence"]), r["stop_id"],
                                              minute(r["arrival_time"]), minute(r["departure_time"])))
    used = {r[1] for stops in stop_times.values() for r in stops}
    stations = []
    stop_number = {}
    for s in rows(archive, "stops"):
        if s["stop_id"] in used:
            stop_number[s["stop_id"]] = len(stations)
            stations.append([s["stop_name"], round(float(s["stop_lon"]) * 1000),
                             round(float(s["stop_lat"]) * 1000)])

    # This publisher lists each actual service date as an addition in calendar_dates.
    if "calendar.txt" in archive.namelist():
        raise ValueError("Feed now supplies weekly rules; expand them before applying exceptions")
    services = defaultdict(set)
    for r in rows(archive, "calendar_dates"):
        days = services[r["service_id"]]
        offset = (civil_date(r["date"]) - start).days
        if r["exception_type"] == "1":
            days.add(offset)
        elif r["exception_type"] == "2":
            days.discard(offset)
        else:
            raise ValueError("Unknown GTFS exception type")
    service_names = sorted({t["service_id"] for t in trips.values()})
    service_numbers = {name: i for i, name in enumerate(service_names)}
    runs = []
    excluded = []
    by_shape = defaultdict(list)
    for tid, trip in sorted(trips.items(), key=lambda pair: pair[1]["trip_short_name"]):
        calls = [[stop_number[s], a, d, 0] for _, s, a, d in sorted(stop_times[tid])]
        if calls:
            # The service interval starts at the first departure and ends at final arrival.
            calls[0][1] = calls[0][2]
            calls[-1][2] = calls[-1][1]
        if len(calls) < 2 or any(a > d for _, a, d, _ in calls) or any(
                left[2] > right[1] for left, right in zip(calls, calls[1:])):
            excluded.append(trip["trip_short_name"])
            continue
        runs.append([trip["trip_short_name"], service_numbers[trip["service_id"]], calls])
        by_shape[trip["shape_id"]].append(calls)

    paths = []
    path_numbers = {}
    for key, group in itertools.groupby(rows(archive, "shapes"), lambda r: r["shape_id"]):
        if key not in by_shape:
            continue
        points = []
        previous_sequence = -1
        for r in group:
            seq = int(r["shape_pt_sequence"])
            if seq <= previous_sequence:
                raise ValueError("Non-monotonic geometry for " + key)
            previous_sequence = seq
            point = (round(float(r["shape_pt_lon"]) * 1000), round(float(r["shape_pt_lat"]) * 1000))
            if not points or distance2(point, points[-1]) >= 9 ** 2:
                points.append(point)
        if len(points) < 2:
            continue
        if points[-1] != point:
            points.append(point)
        for calls in by_shape[key]:
            anchors = [tuple(stations[call[0]][1:]) for call in calls]
            curve = points if distance2(anchors[0], points[0]) <= distance2(anchors[0], points[-1]) else points[::-1]
            snaps = []
            after = 0
            for station in anchors:
                nearest = min(range(after, len(curve)), key=lambda j: distance2(station, curve[j]))
                # Some shapes omit an intermediate station. Do not draw spurious detours.
                if distance2(station, curve[nearest]) > 32 ** 2:
                    snaps.append(None)
                else:
                    snaps.append(nearest)
                    after = nearest
            for i, (first, last) in enumerate(zip(snaps, snaps[1:])):
                if first is None or last is None or last <= first:
                    continue
                path = simplify([anchors[i], *curve[first + 1:last], anchors[i + 1]])
                forward = path[0] <= path[-1]
                canonical = path if forward else path[::-1]
                if canonical not in path_numbers:
                    paths.append([n for pt in canonical for n in pt])
                    path_numbers[canonical] = len(paths)
                calls[i][3] = path_numbers[canonical] * (1 if forward else -1)

    return dict(version=meta["feed_version"], start=start.isoformat(), end=end.isoformat(),
                publisher=meta["feed_publisher_name"], source="https://github.com/wensimehrp/chinese-railway-gtfs",
                license="https://creativecommons.org/licenses/by/4.0/", excluded=excluded, stations=stations,
                services=[sorted(services[name]) for name in service_names], paths=paths, trips=runs)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("zip", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    with zipfile.ZipFile(args.zip) as source:
        data = prepare(source)
    # Replace only after the full archive and resulting JSON have been processed.
    pending = args.output.with_suffix(".tmp")
    pending.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    pending.replace(args.output)
    print(f"{len(data['trips'])} trips, {len(data['stations'])} stations, {len(data['paths'])} shared paths")
