#!/usr/bin/env python3
"""Release checks that run in CI before anything is built or published.

- The plugin version is the same in the Claude plugin manifest, the marketplace
  listing, the portable root plugin.json and, where present, gemini-extension.json.
- With --tag, the git tag is that version with a leading "v" (v1.3.9).
- server.json (the MCP Registry entry) has a name, a semantic version and only
  https remotes. Its version is the registry entry's own and moves only when the
  connector entry changes, so it is not compared with the plugin version.

Usage:
  python3 scripts/check_release.py              check versions and server.json
  python3 scripts/check_release.py --tag v1.3.9 also check the tag
  python3 scripts/check_release.py --print plugin-version|server-version|server-name
"""
import argparse
import json
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parents[1]
SEMVER = re.compile(r"^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$")


def read_json(rel):
    return json.loads((ROOT / rel).read_text(encoding="utf-8"))


def plugin_versions():
    marketplace = read_json(".claude-plugin/marketplace.json")
    listed = marketplace["plugins"]
    if len(listed) != 1:
        raise SystemExit(f"Expected one plugin in .claude-plugin/marketplace.json, found {len(listed)}")
    source = listed[0]["source"].removeprefix("./")
    versions = {
        f"{source}/.claude-plugin/plugin.json": read_json(f"{source}/.claude-plugin/plugin.json").get("version"),
        ".claude-plugin/marketplace.json": listed[0].get("version"),
        "plugin.json": read_json("plugin.json").get("version"),
    }
    # The Gemini CLI extension manifest, where the repository has one, carries the same version.
    if (ROOT / "gemini-extension.json").exists():
        versions["gemini-extension.json"] = read_json("gemini-extension.json").get("version")
    return versions


def check(tag=None):
    errors = []
    versions = plugin_versions()
    distinct = set(versions.values())
    if len(distinct) != 1:
        errors.append("Plugin versions disagree: " + ", ".join(f"{k} = {v}" for k, v in versions.items()))
    version = next(iter(versions.values()))
    if not isinstance(version, str) or not SEMVER.match(version):
        errors.append(f"Plugin version {version!r} is not a semantic version like 1.3.9")
    if tag is not None and tag != f"v{version}":
        errors.append(f"Tag {tag} does not match the plugin version {version}; expected v{version}")

    server = read_json("server.json")
    if not server.get("name"):
        errors.append("server.json has no name")
    if not SEMVER.match(str(server.get("version", ""))):
        errors.append(f"server.json version {server.get('version')!r} is not a semantic version")
    remotes = server.get("remotes") or []
    if not remotes:
        errors.append("server.json has no remotes")
    for remote in remotes:
        if not str(remote.get("url", "")).startswith("https://"):
            errors.append(f"server.json remote {remote.get('url')!r} is not https")

    if errors:
        for e in errors:
            print(f"::error::{e}")
        raise SystemExit(1)
    print(f"PASS: plugin version {version} in all {len(versions)} manifests"
          + (f", matches tag {tag}" if tag else "")
          + f"; server.json {server['name']} {server['version']}")


def registry_status(base="https://registry.modelcontextprotocol.io"):
    """Read-only: is server.json's version already in the MCP Registry?

    Prints one line for the job summary and never fails the run, because the
    registry being slow or down says nothing about this repository.
    """
    import urllib.error
    import urllib.parse
    import urllib.request

    server = read_json("server.json")
    name, version = server["name"], server["version"]
    url = f"{base}/v0.1/servers/{urllib.parse.quote(name, safe='')}/versions"
    try:
        with urllib.request.urlopen(url, timeout=30) as resp:
            listed = json.load(resp).get("servers", [])
        published = [s.get("server", {}).get("version") for s in listed]
    except urllib.error.HTTPError as e:
        if e.code != 404:
            print(f"Could not read the MCP Registry (HTTP {e.code}); check it by hand before publishing.")
            return
        published = []
    except (urllib.error.URLError, TimeoutError, ValueError) as e:
        print(f"Could not read the MCP Registry ({e}); check it by hand before publishing.")
        return
    shown = ", ".join(v for v in published if v) or "none"
    if version in published:
        print(f"{name} {version} is already in the MCP Registry (published: {shown}). Nothing to publish; "
              "raise server.json's version first if the entry changed.")
    else:
        print(f"{name} {version} is not in the MCP Registry yet (published: {shown}). After merging to main, "
              "run the registry publish workflow from the Actions tab; it waits for approval.")


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--tag")
    parser.add_argument("--print", choices=["plugin-version", "server-version", "server-name"])
    parser.add_argument("--registry-status", action="store_true")
    args = parser.parse_args()
    if args.registry_status:
        registry_status()
    elif args.print == "plugin-version":
        print(read_json("plugin.json")["version"])
    elif args.print == "server-version":
        print(read_json("server.json")["version"])
    elif args.print == "server-name":
        print(read_json("server.json")["name"])
    else:
        check(args.tag)


if __name__ == "__main__":
    sys.exit(main())
