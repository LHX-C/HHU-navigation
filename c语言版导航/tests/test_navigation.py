import json
import unittest
from pathlib import Path

from navigation import catalog, plan


class NavigationTests(unittest.TestCase):
    def test_map_matches_native_catalog(self):
        geometry = Path(__file__).resolve().parents[1] / "assets" / "geometry.json"
        shapes = json.loads(geometry.read_text(encoding="utf-8"))
        data = catalog()
        self.assertEqual(len(data["places"]), len(shapes["places"]))
        keys = {f"{min(r['from'], r['to'])}-{max(r['from'], r['to'])}" for r in data["roads"]}
        self.assertEqual(keys, set(shapes["roads"]))

    def test_distance_and_time_take_different_routes(self):
        shortest = plan(1, 4)
        fastest = plan(1, 4, preference="time")
        self.assertEqual((shortest["distance"], shortest["seconds"]), (555, 534))
        self.assertEqual((fastest["distance"], fastest["seconds"]), (585, 468))

    def test_one_way_closure_does_not_leak_into_another_query(self):
        closed = {(1, 14)}
        self.assertIsNone(plan(1, 4, mode="bike", closures=closed))
        self.assertIsNotNone(plan(4, 1, mode="bike", closures=closed))
        self.assertIsNotNone(plan(1, 4, mode="bike"))

    def test_slope_and_segment_directions_cross_the_native_interface(self):
        # 公共教学楼 → 图书馆，正向坡度 4%，反向为 -4%。
        for a, b, grade in [(5, 4, 4), (4, 5, -4)]:
            route = plan(a, b, slopes={12: 4})
            segment, = route["segments"]
            self.assertEqual((segment["from"], segment["to"], segment["grade"]), (a, b, grade))

    def test_waypoint_order_and_stop_minutes(self):
        stops = [17, 15, 6]
        fixed = plan(1, 2, stops)
        best = plan(1, 2, stops, auto=True)
        self.assertEqual(fixed["waypoints"], stops)
        self.assertCountEqual(best["waypoints"], stops)
        self.assertLess(best["distance"], fixed["distance"])
        self.assertEqual(best["stop_minutes"], 60)
        self.assertEqual(best["seconds"], sum(s["seconds"] for s in best["segments"]))
