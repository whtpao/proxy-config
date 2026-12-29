"""Exercise priority routing inputs and the release compiler without network access."""
import os
from pathlib import Path
import subprocess
import tempfile
import unittest

from custom_rules import MEDIA_IP, PRIORITY_ONLY, TARGETS, merge, priority_files, read_custom


class PriorityFilesTest(unittest.TestCase):
    def test_coverage_and_removal(self):
        empty = priority_files({})
        self.assertEqual(len(empty), 24)
        for key in (*TARGETS, *PRIORITY_ONLY):
            item = "192.0.2.0/24" if key.endswith("-ip") else "one.example.com"
            outputs = priority_files({key: {item}})
            self.assertEqual(outputs.keys(), empty.keys())
            dest = {"private": "direct", "steam-cn": "direct", "games-cn": "direct",
                    "private-ip": "direct-ip"}.get(key, key)
            self.assertIn(item.encode(), outputs[dest + ".txt"].splitlines())
            self.assertNotIn(item.encode(), empty[dest + ".txt"].splitlines())
            if key in ("ai", "google", "youtube", "telegram", "facebook", "instagram",
                       "twitter", "disney", "tiktok", "proxy"):
                self.assertIn(item.encode(), outputs["overseas.txt"].splitlines())

    def test_media_ranges_do_not_enter_generic_direct(self):
        for media in MEDIA_IP:
            outputs = priority_files({media: {"192.0.2.0/24"}})
            self.assertNotIn(media, TARGETS)
            self.assertEqual(outputs[media + ".txt"].splitlines()[1:], [b"192.0.2.0/24"])
            self.assertEqual(outputs["direct-ip.txt"], priority_files({})["direct-ip.txt"])
            with tempfile.TemporaryDirectory() as tmp:
                path = Path(tmp) / "custom.yaml"
                for bad in ("media.example", "192.0.2.1/24", "192.0.2.1"):
                    path.write_text(f"{media}: [{bad}]\n")
                    with self.assertRaises(ValueError):
                        read_custom(path)

    def test_media_providers_are_independent(self):
        custom = {"wemeet-cn-ip": {"192.0.2.0/24"}, "dingrtc-cn-ip": {"198.51.100.0/24"}}
        outputs = priority_files(custom)
        for key in MEDIA_IP:
            with self.subTest(key=key):
                self.assertEqual(outputs[key + ".txt"].decode().splitlines()[1:], sorted(custom[key]))
        self.assertEqual(outputs["direct-ip.txt"], priority_files({})["direct-ip.txt"])

    def test_rtc_domains_stay_separate(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "custom.yaml"
            path.write_text("webrtc-cn: [+.Call.example, media.other.example]\n")
            custom = read_custom(path)
            outputs = priority_files(custom)
            self.assertEqual(outputs["webrtc-cn.txt"].splitlines()[1:],
                             [b"+.call.example", b"media.other.example"])
            self.assertEqual(outputs["direct.txt"], priority_files({})["direct.txt"])
            self.assertNotIn("webrtc-cn", TARGETS)
            for invalid in ("[192.0.2.0/24]", "[+.com]", "[]\nwebrtc-cn: []"):
                path.write_text("webrtc-cn: " + invalid + "\n")
                with self.assertRaises(ValueError):
                    read_custom(path)

    def test_exact_host_under_public_suffix(self):
        custom = {"proxy": {"example.org", "video.example.net"}}
        with tempfile.TemporaryDirectory() as tmp:
            folder = Path(tmp)
            (folder / "input.txt").write_text("+.example.org\n+.example.net\n")
            subprocess.run([os.environ.get("MIHOMO", "mihomo"), "convert-ruleset",
                            "domain", "text", "input.txt", "base.mrs"], cwd=folder, check=True)
            original = (folder / "base.mrs").read_bytes()
            merged = merge(original, "proxy", custom)
            self.assertEqual(merge(merged, "proxy", custom), merged)
            self.assertEqual(merge(original, "proxy", {}), original)
        lines = priority_files(custom)["overseas.txt"].splitlines()
        self.assertIn(b"example.org", lines)
        self.assertNotIn(b"+.example.org", lines)
        self.assertIn(b"video.example.net", lines)


if __name__ == "__main__":
    unittest.main()
