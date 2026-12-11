import random
import unittest

from scripts.analyze_combination_ablation import bool_features, bootstrap_stats, holm_adjust, metrics


class CombinationAblationTests(unittest.TestCase):
    def test_directional_feature_mapping_for_long(self):
        row = {
            "features": {
                "direction": "long",
                "poiType": "OB",
                "bias4H": "bullish",
                "bias1H": "bullish",
                "pd4H": "discount",
                "pd1H": "discount",
                "poiTestCount": 0,
                "externalSweep4hType": "sweep_low",
                "marketRegime": "BALANCED_SWING",
                "marketRegimeDirection": "neutral",
                "killzoneActive": True,
                "marketWindowActive": True,
                "grade": "A+",
            }
        }
        flags = bool_features(row)
        self.assertTrue(flags["htf_aligned"])
        self.assertTrue(flags["pd_4h_directional"])
        self.assertTrue(flags["sweep_4h_aligned"])
        self.assertTrue(flags["killzone"])
        self.assertTrue(flags["market_window"])
        self.assertTrue(flags["grade_a"])

    def test_metrics_use_rr_achieved_not_win_rate_proxy(self):
        rows = [
            {"detectedTimestamp": 1_800_000_000_000, "_detected_ms": 1_800_000_000_000,
             "outcomeStatus": "TAKE_PROFIT", "rrAchieved": 2.0, "exitTimestamp": 1_800_000_060_000},
            {"detectedTimestamp": 1_800_086_400_000, "_detected_ms": 1_800_086_400_000,
             "outcomeStatus": "STOP_LOSS", "rrAchieved": -1.0, "exitTimestamp": 1_800_086_460_000},
        ]
        result = metrics(rows)
        self.assertEqual(result["n"], 2)
        self.assertEqual(result["net_r"], 1.0)
        self.assertEqual(result["expectancy_r"], 0.5)
        self.assertAlmostEqual(result["profit_factor"], 2.0)

    def test_centered_bootstrap_p_value_uses_zero_null_threshold(self):
        rows = []
        start = 1_800_000_000_000
        for day in range(20):
            detected = start + day * 86_400_000
            rows.append({
                "_detected_ms": detected,
                "outcomeStatus": "TAKE_PROFIT" if day % 2 else "STOP_LOSS",
                "rrAchieved": 2.0 if day % 2 else 0.0,
                "exitTimestamp": detected + 60_000,
            })
        result = bootstrap_stats(rows, random.Random(42))
        self.assertIsNotNone(result["p_positive"])
        self.assertGreater(result["p_positive"], 0.35)
        self.assertLess(result["p_positive"], 0.65)

    def test_holm_adjustment_is_monotone(self):
        items = [
            {"train_p_positive": 0.03},
            {"train_p_positive": 0.01},
            {"train_p_positive": 0.20},
        ]
        holm_adjust(items)
        adjusted = sorted(x["holm_adjusted_p"] for x in items)
        self.assertEqual(adjusted, sorted(adjusted))
        self.assertTrue(all(0 <= x <= 1 for x in adjusted))


if __name__ == "__main__":
    unittest.main()
