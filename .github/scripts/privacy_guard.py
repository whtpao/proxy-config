#!/usr/bin/env python3
# proxy-config privacy hook v1
"""Local Git checks for staged data, commit metadata and outgoing history. No network."""
import hashlib
import os
from pathlib import Path
import re
import subprocess
import sys
import tempfile
from urllib.parse import unquote_to_bytes

HOOKS = ("pre-commit", "commit-msg", "pre-push")
MARKER = b"# proxy-config privacy hook v1\n"


class Reject(Exception):
    """A redacted explanation safe to display in a terminal."""


def git(*args, input_data=None):
    return subprocess.run(
        ["git", *args], input=input_data, stdout=subprocess.PIPE,
        stderr=subprocess.PIPE, check=True,
    ).stdout


def private_dir():
    return Path(os.fsdecode(git("rev-parse", "--git-common-dir").rstrip(b"\n")))


def write_local(path, content, mode):
    path.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as f:
        f.write(content)
        os.fchmod(f.fileno(), mode)
    os.replace(f.name, path)


def install():
    configured = subprocess.run(["git", "config", "--get", "core.hooksPath"],
                                stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    if configured.returncode != 1:
        raise Reject("已配置 core.hooksPath，请先检查原有钩子。")
    paths = [private_dir() / "hooks" / hook for hook in HOOKS]
    for path in paths:
        if path.is_symlink() or (path.exists() and MARKER not in path.read_bytes()[:100]):
            raise Reject("检测到其他 Git 钩子，已保留原文件。")
    for path in paths:
        write_local(path, Path(__file__).read_bytes(), 0o700)
    print("已安装本仓库的 pre-commit、commit-msg、pre-push。")


# Optional local endpoint list. Store only salted fingerprints inside .git.
# This is a matching aid, not an encrypted backup or a place to store passwords.
ADDRESS = re.compile(rb"(?i)(?<![a-z0-9_-])(?:[a-z0-9_-]+\.)+[a-z0-9-]+(?![a-z0-9_-])")


def remember(lines):
    hosts = {v.strip().lower().rstrip(b".") for v in lines if v.strip()}
    if not hosts or any(not ADDRESS.fullmatch(v) for v in hosts):
        raise Reject("请输入每行一个域名或 IPv4 地址。")
    salt = os.urandom(16)
    values = sorted(hashlib.sha256(salt + host).hexdigest() for host in hosts)
    data = "\n".join([salt.hex(), *values]) + "\n"
    write_local(private_dir() / "info" / "private-endpoints", data.encode(), 0o600)
    print("已替换本地地址指纹，共 %d 条。" % len(values))


def local_endpoints():
    path = private_dir() / "info" / "private-endpoints"
    if not path.exists():
        return None
    lines = path.read_text(encoding="ascii").splitlines()
    if len(lines) < 2 or len(lines[0]) != 32 or any(len(v) != 64 for v in lines[1:]):
        raise Reject("本地地址指纹文件格式错误。")
    return bytes.fromhex(lines[0]), {bytes.fromhex(v) for v in lines[1:]}


def contains_endpoint(data, endpoints):
    if not endpoints:
        return False
    salt, blocked = endpoints
    for m in ADDRESS.finditer(data):
        host = m.group().lower()
        # Match an exact IPv4 address or a whole domain label and its subdomains.
        while b"." in host:
            if hashlib.sha256(salt + host).digest() in blocked:
                return True
            if host[-1:].isdigit():
                break
            host = host.partition(b".")[2]
    return False


RULES = {
    "私钥": rb"-----BEGIN (?:[A-Z0-9 ]+ )?PRIVATE KEY-----|PuTTY-User-Key-File-[0-9]+:",
    "SSH 公钥": rb"\b(?:ssh-(?:ed25519|rsa)|ecdsa-sha2-\S+)\s+[a-z0-9+/=]{32,}",
    "代理分享链接": rb"\b(?:ssr?|vmess|vless|trojan|hy2|hysteria2?|tuic|socks[45]?|snell|anytls|wireguard|shadowrocket|clash)://",
    "带认证信息的链接": rb"https?://[^/\s]{1,128}:[^/\s]{1,255}@|[?&](?:token|key|auth|secret|password|uuid|access_token)=[^&\s]{5,}|/api/v[0-9]+/client/subscribe\b",
    "访问令牌": rb"\b(?:gh[pousr]_[a-z0-9]{20,}|github_pat_[a-z0-9_]{24,}|AKIA[A-Z0-9]{16}|Bearer\s+[a-z0-9._=-]{20,})",
    "节点 UUID": rb"(?<![\w.-])(?:[a-f0-9]{8}-)(?:[a-f0-9]{4}-){3}[a-f0-9]{12}(?![\w.-])",
    "认证字段": rb"""(?:^|[,\s{])["']?(?:password|passwd|private[-_]?key|short[-_]?id|api[-_]?key|access[-_]?token|auth[-_]?token|client[-_]?secret|token|secret|uuid)["']?\s*[:=]\s*["']?[^\s"'\x60{},;]{3,}""",
    "代理服务器字段": rb"""(?:^|[,\s{])["']?(?:server|servername|sni)["']?\s*:\s*["']?(?:[a-z0-9_-]+\.)+[a-z0-9_-]+""",
    "个人配置": rb"\b(?:const|let|var)\s+(?:privateFronts|residentialList)\s*=|/(?:Users|home)/[a-z0-9_.-]+/",
}
PATTERNS = [(key, re.compile(pattern, re.I | re.M)) for key, pattern in RULES.items()]
EMAIL = re.compile(rb"(?i)[a-z0-9_+.\[\]-]+@(?:[a-z0-9-]+\.)+[a-z]{2,24}\b")
FILE = re.compile(
    rb"(?i)(?:^|/)(?:\.env(?:\..+)?|id_(?:ed25519|rsa|ecdsa)(?:_sk)?|VPS-SSH[^/]*\.md|"
    rb"(?:credentials|secrets|subscription|subscriptions|local-proxies|local-nodes)\.[^/]+|"
    rb"private[^/]*\.(?:js|json|ya?ml|conf)|.*\.(?:local|private)\.[^/]+)$|"
    rb"(?:^|/)(?:\.ssh|private|clash_config|\.local)/|"
    rb"\.(?:key|pem|pfx|p12|mobileconfig|ovpn|pcapng?|bundle|bak|backup|log|kdbx|jks|secrets?)$"
)

def check_text(data, endpoints):
    # Never include a matching value, line, pathname or email in error output.
    for _ in range(3):
        for reason, pattern in PATTERNS:
            if pattern.search(data):
                raise Reject(reason)
        for match in EMAIL.finditer(data):
            email = match.group().lower()
            if email.endswith(b"@users.noreply.github.com") or email in (b"steam@cn.mrs", b"category-games@cn.mrs"):
                continue
            if email not in (b"noreply@github.com", b"git@github.com"):
                raise Reject("非匿名邮箱")
        if contains_endpoint(data, endpoints):
            raise Reject("本地登记的私人地址")
        if b"%" not in data:
            break
        decoded = unquote_to_bytes(data)
        if decoded == data:
            break
        data = decoded


def identity(value):
    match = re.fullmatch(rb"(.+) <([^<>]+)> [0-9]+ [+-][0-9]{4}", value.strip())
    if not match:
        raise Reject("无法核对 Git 身份")
    name, email = match.groups()
    name, email = name.lower(), email.lower()
    if (name, email) == (b"github", b"noreply@github.com"):
        return
    login = re.fullmatch(rb"(?:[0-9]+\+)?([a-z0-9-]+(?:\[bot\])?)@users\.noreply\.github\.com", email)
    if not login or name != login[1]:
        raise Reject("请使用公开 GitHub 用户名及对应的 noreply 提交邮箱")


def staged_identity():
    for key in ("GIT_AUTHOR_IDENT", "GIT_COMMITTER_IDENT"):
        identity(git("var", key))


def check_diff(diff, endpoints, seen):
    entries = diff.rstrip(b"\0").split(b"\0") if diff else []
    if len(entries) % 2:
        raise Reject("无法核对变更清单")
    for header, path in zip(entries[::2], entries[1::2]):
        _, mode, _, oid, _ = header.split()
        if FILE.search(path) and path.rsplit(b"/", 1)[-1] not in (b".env.example", b".env.sample"):
            raise Reject("私人文件类型或路径")
        check_text(path, endpoints)
        if mode == b"160000":
            raise Reject("请单独审查子模块")
        if oid in seen:
            continue
        blob = git("cat-file", "blob", oid)
        if path.endswith(b".mrs") and path.startswith(b"clash/mrs/") and blob.startswith(b"\x28\xb5\x2f\xfd"):
            # Compiled MRS are checked by the rule generator. Scan their text sources here.
            continue
        check_text(blob.replace(b"\0", b""), endpoints)
        seen.add(oid)


DIFF_FLAGS = ("--raw", "-z", "--no-abbrev", "--no-ext-diff", "--no-renames", "--diff-filter=ACMT")


def staged(endpoints):
    staged_identity()
    check_diff(git("diff", "--cached", *DIFF_FLAGS), endpoints, set())


def history(revs, endpoints):
    seen = set()
    for sha in git("rev-list", *revs).splitlines():
        raw = git("cat-file", "commit", sha)
        headers, message = raw.split(b"\n\n", 1)
        for key in (b"author ", b"committer "):
            fields = [line[len(key):] for line in headers.splitlines() if line.startswith(key)]
            if len(fields) != 1:
                raise Reject("提交身份格式异常")
            identity(fields[0])
        check_text(message, endpoints)
        check_diff(git("diff-tree", "--root", "-m", "-r", "--no-commit-id", *DIFF_FLAGS, sha), endpoints, seen)


def push(lines, endpoints):
    for line in lines:
        _, local, ref, remote = line.split()
        if not local.strip(b"0"):
            continue  # deletion
        check_text(ref, endpoints)
        revs = [local]
        if remote.strip(b"0") and subprocess.run(
            ["git", "cat-file", "-e", remote], stderr=subprocess.DEVNULL
        ).returncode == 0:
            revs.append(b"^" + remote)
        history(revs, endpoints)


def main():
    hook = Path(sys.argv[0]).name
    if hook not in HOOKS:
        if len(sys.argv) != 2 or sys.argv[1] not in ("install", "remember", "staged", "audit"):
            raise Reject("请使用 privacy_guard.py install | remember | staged | audit")
        hook = sys.argv[1]
    if hook == "install":
        return install()
    if hook == "remember":
        return remember(sys.stdin.buffer)
    endpoints = local_endpoints()
    if hook in ("pre-commit", "staged"):
        staged(endpoints)
    elif hook == "commit-msg":
        check_text(Path(sys.argv[1]).read_bytes(), endpoints)
    elif hook == "pre-push":
        push(sys.stdin.buffer, endpoints)
    elif hook == "audit":
        history(["HEAD"], endpoints)


if __name__ == "__main__":
    try:
        main()
    except Reject as err:
        sys.exit("隐私检查未通过，" + str(err))
    except (OSError, ValueError, subprocess.CalledProcessError):
        sys.exit("隐私检查未能完成，请检查 Git 状态和本地钩子配置。")
