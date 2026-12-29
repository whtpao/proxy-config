"""Check the files staged for publication, independently of the renderer."""
from ipaddress import ip_network
import unittest

from custom_rules import MEDIA_IP, TARGETS, read_custom
from shadowrocket import ROOT, decode


def clash(key):
    return decode((ROOT / "clash/mrs" / (TARGETS[key] + ".mrs")).read_bytes(), key)


def rocket(path):
    return (ROOT / "shadowrocket" / path).read_text(encoding="ascii").splitlines()


class SharedSetsTest(unittest.TestCase):
    def test_general_domains(self):
        for key, required in (
            ("direct", {".cn", ".baidu.com", ".qq.com"}),
            ("proxy", {".google.com", ".github.com"}),
        ):
            with self.subTest(key=key):
                lines = rocket(f"domains/{key}.txt")
                self.assertTrue(required.issubset(lines))
                # A bare name is exact. A leading dot must round-trip to +.
                actual = {"+" + line if line.startswith(".") else line for line in lines}
                self.assertEqual(len(lines), len(actual))
                self.assertEqual(actual, clash(key))

    def test_rtc_app_domains(self):
        expected = read_custom(ROOT / "clash/custom.yaml").get("webrtc-cn", set())
        calls = (ROOT / "clash/priority/webrtc-cn.txt").read_text().splitlines()
        self.assertEqual([s for s in calls if s and not s.startswith("#")], sorted(expected))
        rocket_calls = []
        for line in rocket("rules/webrtc-cn.list"):
            if not line or line.startswith("#"):
                continue
            kind, host = line.split(",")
            self.assertIn(kind, {"DOMAIN", "DOMAIN-SUFFIX"})
            rocket_calls.append(("+." if kind == "DOMAIN-SUFFIX" else "") + host)
        self.assertEqual(rocket_calls, sorted(expected))

    def test_iphone_media_priority(self):
        custom = read_custom(ROOT / "clash/custom.yaml")
        for key in MEDIA_IP:
            expected = custom.get(key, set())
            lines = (ROOT / f"clash/priority/{key}.txt").read_text().splitlines()
            self.assertEqual([s for s in lines if s and not s.startswith("#")], sorted(expected))
            self.assertNotIn(key, TARGETS)

    def test_private_and_cn_ip(self):
        for name, key in (("private", "private-ip"), ("cn-ip", "direct-ip")):
            with self.subTest(name=name):
                domains, nets = set(), set()
                for line in rocket(f"rules/{name}.list"):
                    if line.startswith("#"):
                        continue
                    kind, value, *options = line.split(",")
                    if kind == "IP-CIDR":
                        self.assertEqual(options, ["no-resolve"])
                        nets.add(ip_network(value))
                    else:
                        self.assertIn(kind, {"DOMAIN", "DOMAIN-SUFFIX"})
                        self.assertFalse(options)
                        domains.add(("+." if kind == "DOMAIN-SUFFIX" else "") + value)
                self.assertEqual(domains, clash("private") if name == "private" else set())
                self.assertEqual({net.version for net in nets}, {4, 6})
                self.assertEqual(nets, {ip_network(value) for value in clash(key)})


if __name__ == "__main__":
    unittest.main()
