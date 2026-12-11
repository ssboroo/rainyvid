import unittest

from hyperframes import _dimensions, build_composition
from pipeline import describe_pipeline
from timeline import TimelineProject
from engine_policy import select_engine, profile_settings


class HyperFramesAdapterTests(unittest.TestCase):
    def test_canvas_dimensions_cover_all_formats(self):
        self.assertEqual(_dimensions({"resolution": "720p", "aspect_ratio": "16:9"}), (1280, 720))
        self.assertEqual(_dimensions({"resolution": "720p", "aspect_ratio": "9:16"}), (720, 1280))
        self.assertEqual(_dimensions({"resolution": "1080p", "aspect_ratio": "1:1"}), (1080, 1080))

    def test_invalid_resolution_is_rejected(self):
        with self.assertRaises(ValueError):
            _dimensions({"resolution": "4k", "aspect_ratio": "16:9"})

    def test_composition_escapes_user_text_and_emits_timing_metadata(self):
        html = build_composition({
            "prompt": "Mongolian story",
            "title": "RAINYVID",
            "duration_seconds": 8,
            "resolution": "720p",
            "aspect_ratio": "16:9",
            "beats": [{"beat": "<script>alert(1)</script>", "durationSeconds": 8}],
            "lyrics": [{"text": "Сарны гэрэл", "start": 1.25, "end": 2.5}],
        })
        self.assertIn("data-width=\"1280\"", html)
        self.assertIn("data-height=\"720\"", html)
        self.assertIn("data-fps=\"24\"", html)
        self.assertNotIn("<script>alert(1)</script>", html)
        self.assertIn("&lt;script&gt;", html)
        self.assertIn("Сарны гэрэл", html)


class AdaptiveEnginePolicyTests(unittest.TestCase):
    def test_auto_profile_is_bounded_and_cpu_only(self):
        result = select_engine({"project_type": "story", "prompt": "simple story"}, "pillow")
        self.assertIn(result["profile"], {"eco", "balanced", "quality"})
        self.assertGreaterEqual(result["workers"], 1)
        self.assertFalse(result["gpu_required"])

    def test_profiles_change_real_render_quality_settings(self):
        self.assertLess(profile_settings("eco")["samples"], profile_settings("balanced")["samples"])
        self.assertLess(profile_settings("balanced")["samples"], profile_settings("quality")["samples"])
        self.assertEqual(profile_settings("eco")["ffmpeg_preset"], "ultrafast")
        self.assertEqual(profile_settings("quality")["crf"], 18)

    def test_explicit_backend_is_respected(self):
        result = select_engine({"project_type": "lyrics"}, "pillow")
        self.assertEqual(result["backend"], "pillow")
        self.assertEqual(result["reason"], "Explicit backend setting")


class TimelineTests(unittest.TestCase):
    def test_valid_empty_timeline(self):
        project = TimelineProject.model_validate({"duration": 10, "tracks": []})
        self.assertEqual(project.duration, 10)

    def test_clip_cannot_exceed_project_duration(self):
        with self.assertRaises(ValueError):
            TimelineProject.model_validate({
                "duration": 10,
                "tracks": [{
                    "id": "voice-1",
                    "kind": "voice",
                    "clips": [{
                        "id": "clip-1", "asset": "voice.wav",
                        "start": 8, "duration": 4,
                    }],
                }],
            })

    def test_pipeline_exposes_expected_stages(self):
        names = [stage["name"] for stage in describe_pipeline()]
        self.assertEqual(names, ["storyboard", "voice", "music", "lyrics", "timeline", "render", "master"])


if __name__ == "__main__":
    unittest.main()
