"""Exercise the same archive validation that runs on the clean publishing runner."""
from io import BytesIO
from pathlib import Path
import stat
import unittest
from zipfile import ZipFile, ZipInfo

from build_clash import render
from publish import BASE, CLASH, OVERRIDES, SCHEMES, allowed, read_bundle


def archive(entries):
    stream = BytesIO()
    with ZipFile(stream, "w") as bundle:
        for path, data in entries.items():
            bundle.writestr(path, data)
    stream.seek(0)
    return stream


class PublishTest(unittest.TestCase):
    def test_real_outputs(self):
        for kind in ("clash", "rules"):
            paths = allowed(kind)
            self.assertNotIn("clash/custom.yaml", paths)
            self.assertNotIn("shadowrocket/template.conf", paths)
            self.assertFalse(any(p.startswith(".github/") for p in paths))
            prefix = "clash/" if kind == "clash" else ""
            expected = {p: Path(p).read_bytes() for p in paths}
            # A settings change can trigger both jobs before the separate JS
            # build has published. Test the new render in that case.
            if kind == "clash":
                for name, variant in OVERRIDES.items():
                    expected[name] = render(
                        Path("clash/template.js").read_text(encoding="utf-8"),
                        Path("clash/settings.json").read_text(encoding="utf-8"), variant=variant).encode("utf-8")
            bundle = archive({p.removeprefix(prefix): data for p, data in expected.items()})
            self.assertEqual(read_bundle(bundle, kind, paths), expected)

    def test_wrong_files(self):
        link = ZipInfo("override.js")
        link.external_attr = (stat.S_IFLNK | 0o777) << 16
        for name in ("../clash/override.js", "/etc/config", ".github/workflows/clash.yml",
                     "template.js", link):
            data = {name: b"bad", "rule-scheme.yaml": b"other"}
            with self.subTest(name=name), self.assertRaises(ValueError):
                read_bundle(archive(data), "clash", CLASH)
        with self.assertRaisesRegex(ValueError, "Incomplete"):
            read_bundle(archive({"rule-scheme.yaml": b"one file"}), "clash", CLASH)
        with self.assertRaisesRegex(ValueError, "does not match"):
            read_bundle(archive({"override.js": b"modified"}), "clash", CLASH)

    def test_unknown_remote_and_extra_section(self):
        name = "shadowrocket/shadowrocket.conf"
        config = Path(name).read_bytes()
        for change in (config.replace(BASE.encode(), b"https://other.invalid/"),
                       config + b"\n[Script]\n"):
            with self.assertRaises(ValueError):
                read_bundle(archive({name: change}), "rules", allowed("rules"))
        for scheme in SCHEMES:
            with self.subTest(scheme=scheme), self.assertRaisesRegex(ValueError, "Clash rule source"):
                read_bundle(archive({Path(scheme).name: b'url: "https://other.invalid/"'}),
                            "clash", CLASH)

    def test_stun_scheme_cannot_replace_compatible_scheme(self):
        files = {Path(p).name: Path(p).read_bytes() for p in SCHEMES}
        for name, variant in OVERRIDES.items():
            files[Path(name).name] = render(
                Path("clash/template.js").read_text(encoding="utf-8"),
                Path("clash/settings.json").read_text(encoding="utf-8"), variant=variant).encode()
        a, b = "rule-scheme.yaml", "rule-scheme-stun.yaml"
        c = "rule-scheme-ios.yaml"
        for broken in ({a: files[b], b: files[a]}, {b: files[b] + b'  - "MATCH,DIRECT"\n'},
                       {c: files[b]}, {c: files[c] + b'  - "MATCH,DIRECT"\n'}):
            with self.assertRaisesRegex(ValueError, "scheme variants"):
                read_bundle(archive({**files, **broken}), "clash", CLASH)

    def test_stun_script_cannot_replace_compatible_script(self):
        template = Path("clash/template.js").read_text(encoding="utf-8")
        settings = Path("clash/settings.json").read_text(encoding="utf-8")
        for name, variant in OVERRIDES.items():
            for other in set(OVERRIDES.values()) - {variant}:
                swapped = render(template, settings, variant=other).encode("utf-8")
                with self.subTest(name=name, other=other), self.assertRaisesRegex(ValueError, "does not match"):
                    read_bundle(archive({Path(name).name: swapped}), "clash", CLASH)


if __name__ == "__main__":
    unittest.main()
