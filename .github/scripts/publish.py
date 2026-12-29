"""Stage only existing generated files, without extracting or running an artifact."""
from pathlib import Path
import json
import re
import stat
import subprocess
import sys
from zipfile import ZipFile

# The isolated publisher imports only the generator from this checkout, never from the bundle.
sys.path.insert(0, str(Path(__file__).resolve().parent))
from build_clash import VARIANTS, render

OVERRIDES = {"clash/" + name: variant for name, variant in VARIANTS.items()}
SCHEMES = {"clash/rule-scheme.yaml", "clash/rule-scheme-stun.yaml", "clash/rule-scheme-ios.yaml"}
CLASH = set(OVERRIDES) | SCHEMES
RULES = re.compile(
    r"clash/(?:priority/[\w-]+\.txt|mrs/(?:geosite|geoip)/[\w@!-]+\.mrs)"
    r"|shadowrocket/(?:shadowrocket\.conf|rules/[\w-]+\.list"
    r"|domains/(?:direct|proxy)\.txt|netflix/netflix\.list)"
)
BASE = "https://raw.githubusercontent.com/whtpao/proxy-config/main/"


def allowed(kind):
    if kind == "clash":
        return CLASH
    if kind != "rules":
        raise ValueError("Unknown publication type")
    tracked = subprocess.check_output(["git", "ls-files"], text=True).splitlines()
    return {path for path in tracked if RULES.fullmatch(path)}


def check_config(name, data, paths):
    if name in OVERRIDES:
        # Compare bytes with the trusted checkout without running the artifact.
        expected_js = render(Path("clash/template.js").read_text(encoding="utf-8"),
                             Path("clash/settings.json").read_text(encoding="utf-8"), variant=OVERRIDES[name])
        if data != expected_js.encode("utf-8"):
            raise ValueError("Clash override does not match the template and settings")
    if name == "shadowrocket/shadowrocket.conf":
        text = data.decode("utf-8")
        sections = [s.strip() for s in text.splitlines() if s.strip().startswith("[")]
        if sections != ["[Proxy Group]", "[Rule]"]:
            raise ValueError("Unexpected Shadowrocket sections")
        expected = {BASE + p for p in paths if p.startswith("shadowrocket/") and p != name}
        urls = re.findall(r"(?i)[a-z][a-z0-9+.-]*://[^,\s]+", text)
        if set(urls) != expected or len(urls) != len(expected):
            raise ValueError("Unexpected Shadowrocket source URLs")
    if name in SCHEMES:
        for url in re.findall(r'(?i)[a-z][a-z0-9+.-]*://[^"\s]+', data.decode("utf-8")):
            if url == "https://www.gstatic.com/generate_204":
                continue
            if not (url.startswith(BASE + "clash/") and RULES.fullmatch(url[len(BASE):])
                    and Path(url[len(BASE):]).is_file()):
                raise ValueError("Unexpected Clash rule source")


def expected_ios_body(standard):
    """Permit only the checked-in iPhone RTC block and its two scoped media providers."""
    if b"\n  cv_route_priority-webrtc-cn:" not in standard:
        return standard

    def guards(name):
        text = Path(f"clash/rules/webrtc-{name}.yaml").read_text(encoding="utf-8")
        rules = [s[4:] for s in text.splitlines() if s.startswith("  - ")]
        if not rules or rules[-1] != "RULE-SET,cv_route_priority-webrtc-cn,DIRECT":
            raise ValueError("Invalid WebRTC snippet")
        return "".join("  - " + json.dumps(r, ensure_ascii=False) + "\n" for r in rules[:-1]).encode()

    original = guards("cn")
    ip = re.search(rb"^  cv_route_priority-direct-ip:\n(?:    [^\n]+\n)+", standard, re.M)
    if not ip or standard.count(original) != 1 or standard.count(b"\n\nrules:\n") != 1:
        raise ValueError("Missing WebRTC block in standard scheme")
    media = b"".join(ip.group().replace(b"direct-ip", key)
                     for key in (b"dingrtc-cn-ip", b"wemeet-cn-ip"))
    return standard.replace(original, guards("ios")).replace(b"\n\nrules:\n", b"\n" + media + b"\nrules:\n")


def read_bundle(archive, kind, paths):
    # Upload-artifact strips the common parent (clash/ for all three variants).
    prefix = "clash/" if kind == "clash" else ""
    files = {}
    with ZipFile(archive) as bundle:
        if sum(info.file_size for info in bundle.infolist()) > 64 * 1024 * 1024:
            raise ValueError("Oversized release")
        for info in bundle.infolist():
            name = prefix + info.filename
            mode = stat.S_IFMT(info.external_attr >> 16)
            if (name not in paths or name in files or mode not in (0, stat.S_IFREG)
                    or not 0 < info.file_size <= 16 * 1024 * 1024):
                raise ValueError(f"Unexpected release entry {name!r}")
            data = bundle.read(info)
            check_config(name, data, paths)
            files[name] = data
    if files.keys() != paths:
        raise ValueError(f"Incomplete release: {sorted(paths - files.keys())}")
    if kind == "clash":
        standard = files["clash/rule-scheme.yaml"]
        header, _, enhanced = files["clash/rule-scheme-stun.yaml"].partition(b"\n")
        # Only a header comment and the three STUN predicates can differ.
        marker = b",(PROTOCOL,STUN)"
        count = 3 if b"\n  cv_route_priority-webrtc-cn:" in standard else 0
        if (not header.startswith(b"#") or b"PROTOCOL,STUN" in standard
                or enhanced.count(marker) != count or enhanced.replace(marker, b"") != standard):
            raise ValueError("Inconsistent Clash rule scheme variants")
        ios_header, _, ios = files["clash/rule-scheme-ios.yaml"].partition(b"\n")
        if not ios_header.startswith(b"# Project Clash iPhone ") or ios != expected_ios_body(standard):
            raise ValueError("Inconsistent iPhone rule scheme variants")
    return files


def stage(kind, folder):
    paths = allowed(kind)
    archive, = folder.iterdir()
    files = read_bundle(archive, kind, paths)
    for path, data in files.items():
        target = Path(path)
        if not target.is_file() or target.resolve() != Path.cwd() / path:
            raise ValueError(f"Invalid publication target {path}")
        if target.read_bytes() != data:
            target.write_bytes(data)
    subprocess.run(["git", "add", "--", *sorted(paths)], check=True)
    staged = subprocess.check_output(["git", "diff", "--cached", "--name-only", "-z"])
    if not set(staged.decode().split("\0")[:-1]) <= paths:
        raise ValueError("Unexpected staged changes")


if __name__ == "__main__":
    stage(sys.argv[1], Path(sys.argv[2]))
