"""Offline regressions. Only temporary repositories and synthetic inputs."""
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

import privacy_guard as guard

SCRIPT = Path(guard.__file__).resolve()
DEMO = b"sample@users.noreply.github.com"
FAKE = b"person" + b"@" + b"invalid.example"
HOST = b"relay.private.example"


class PrivacyGuardTest(unittest.TestCase):
    def test_private_values_and_encodings(self):
        samples = [
            b"vmess" + b"://content",
            b"hy2" + b"%3A%2F%2Fhost",
            b"https://host.invalid/?" + b"token" + b"=example",
            b"https://" + b"name:pass" + b"@host.invalid/",
            b"-----BEGIN " + b"OPENSSH PRIVATE KEY-----",
            b"api_key" + b" = 'sample-value'",
            b"password" + b': "!p1234"',
            b'{"server"' + b': "node.invalid"}',
            b"ghp_" + b"x" * 32,
            b"deadbeef-" + b"1111-" * 3 + b"0123456789ab",
            FAKE,
        ]
        for value in samples:
            with self.assertRaises(guard.Reject):
                guard.check_text(value, None)

    def test_public_examples(self):
        guard.check_text(b"steam@cn.mrs\n+.example.org\n192.0.2.0/24\n" + DEMO, None)
        guard.identity(b"sample <123+" + DEMO + b"> 1234 +0000")
        with self.assertRaises(guard.Reject):
            guard.identity(b"Someone <" + DEMO + b"> 1234 +0000")


class LocalHooksTest(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.root = Path(folder.name)
        self.env = {k: v for k, v in os.environ.items() if not k.startswith("GIT_")}
        self.env.update(GIT_CONFIG_NOSYSTEM="1", GIT_CONFIG_GLOBAL=os.devnull)
        self.run_tool("git", "init", "-q", "-b", "main")
        self.run_tool("git", "config", "user.name", "sample")
        self.run_tool("git", "config", "user.email", DEMO.decode())

    def run_tool(self, *args, data=None, rejected=False):
        p = subprocess.run(args, cwd=self.root, input=data, env=self.env,
                           stdout=subprocess.PIPE, stderr=subprocess.PIPE)
        if rejected:
            self.assertNotEqual(p.returncode, 0)
            self.assertIn("隐私检查".encode(), p.stderr)
            self.assertNotIn(FAKE, p.stderr)
            self.assertNotIn(HOST, p.stderr)
        else:
            self.assertEqual(p.returncode, 0, p.stderr)
        return p.stdout.strip()

    def install(self):
        self.run_tool(sys.executable, SCRIPT, "install")
        self.run_tool(sys.executable, SCRIPT, "remember", data=HOST + b"\n192.0.2.18\n")

    def stage(self, data):
        (self.root / "data.txt").write_bytes(data)
        self.run_tool("git", "add", "data.txt")

    def test_index_not_worktree(self):
        self.install()
        self.install()
        saved = (self.root / ".git/info/private-endpoints").read_bytes()
        self.assertNotIn(HOST, saved)
        self.stage(b"deep." + HOST)
        (self.root / "data.txt").write_bytes(b"safe")
        self.run_tool("git", "commit", "-qm", "demo", rejected=True)
        self.stage(b"192.0.2.18")
        self.run_tool("git", "commit", "-qm", "demo", rejected=True)
        self.stage(b"192.0.2.180\nother" + HOST)
        self.run_tool("git", "commit", "-qm", "public rules")
        self.run_tool(sys.executable, SCRIPT, "audit")

    def test_identity_message_and_forced_file(self):
        self.install()
        self.stage(b"ok")
        self.run_tool("git", "commit", "-qm", FAKE.decode(), rejected=True)
        self.run_tool("git", "-c", "user.email=" + FAKE.decode(), "commit", "-qm", "demo", rejected=True)
        (self.root / ".env").write_text("ordinary")
        self.run_tool("git", "add", "-f", ".env")
        self.run_tool("git", "commit", "-qm", "demo", rejected=True)

    def test_existing_hooks_preserved(self):
        existing = self.root / ".git/hooks/commit-msg"
        existing.write_bytes(b"existing")
        self.run_tool(sys.executable, SCRIPT, "install", rejected=True)
        self.assertEqual(existing.read_bytes(), b"existing")
        self.assertFalse((self.root / ".git/hooks/pre-commit").exists())

    def test_push_checks_intermediate_commits(self):
        self.install()
        remote = self.root / "remote.git"
        self.run_tool("git", "init", "-q", "--bare", remote)
        self.stage(b"safe")
        self.run_tool("git", "commit", "-qm", "base")
        self.run_tool("git", "push", "-q", str(remote), "main")
        self.stage(HOST)
        self.run_tool("git", "commit", "--no-verify", "-qm", "bad intermediate")
        self.stage(b"safe again")
        self.run_tool("git", "commit", "-qm", "removed")
        self.run_tool("git", "push", "-q", str(remote), "main", rejected=True)


if __name__ == "__main__":
    unittest.main()
