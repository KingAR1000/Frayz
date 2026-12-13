"""Check release files, update feeds and download URLs before publishing."""
import argparse
import configparser
import hashlib
import tarfile
import zipfile
from pathlib import Path
from xml.etree import ElementTree

ROOT = Path(__file__).resolve().parents[2]
DIST = ROOT / "dist"
SITE = ROOT / "website"


def digest(path, algorithm):
    h = hashlib.new(algorithm)
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1024 * 1024), b""):
            h.update(chunk)
    return h.hexdigest()


def check(actual, expected, field):
    if actual != expected:
        raise SystemExit(f"{field}: got {actual!r}, expected {expected!r}")


def check_update(target, app_ini, mar, version):
    config = configparser.ConfigParser()
    config.read_string(app_ini.decode())
    app = config["App"]
    check(app["Name"], "Frayz", target)
    tree = ElementTree.parse(SITE / "updates/release" / target / "update.xml")
    update, = tree.findall("update")
    patch, = update.findall("patch")
    check(update.get("displayVersion"), version, target)
    check(update.get("buildID"), app["BuildID"], target)
    for field in ("platformVersion", "appVersion"):
        check(update.get(field), app["Version"], field)
    check(patch.get("type"), "complete", target)
    check(patch.get("size"), str(mar.stat().st_size), mar.name)
    check(patch.get("hashFunction"), "sha512", target)
    check(patch.get("hashValue"), digest(mar, "sha512"), mar.name)
    check(patch.get("URL"), f"{base_url(version)}/{mar.name}", target)
    return app["Version"], app["BuildID"]


def base_url(version):
    return f"https://github.com/KingAR1000/Frayz/releases/download/v{version}"


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("version")
    parser.add_argument("--windows", action="store_true")
    args = parser.parse_args()
    version = args.version
    prefix = f"frayz-{version}-"
    linux = prefix + "linux-x86_64"
    windows = prefix + "win64"
    downloads = [linux + ext for ext in (".tar.xz", ".rpm", ".AppImage")]
    downloads.append(prefix + "linux-amd64.deb")
    files = [linux + ".complete.mar"]
    if args.windows:
        downloads.append(windows + "-setup.exe")
        files.extend([windows + ".zip", windows + ".complete.mar"])
    page = (SITE / "index.html").read_text()
    for name in downloads:
        if f'href="{base_url(version)}/{name}"' not in page:
            raise SystemExit(f"Missing website link: {name}")
    sums = (DIST / "SHA256SUMS").read_text().splitlines()
    check(sorted(sums), sorted(f"{digest(DIST / name, 'sha256')}  {name}"
                               for name in downloads + files), "SHA256SUMS")
    with tarfile.open(DIST / (linux + ".tar.xz")) as archive:
        ini = archive.extractfile("frayz/application.ini").read()
    build = check_update("Linux_x86_64-gcc3", ini, DIST / files[0], version)
    if args.windows:
        with zipfile.ZipFile(DIST / (windows + ".zip")) as archive:
            check(archive.testzip(), None, "Windows zip")
            ini = archive.read("frayz/application.ini")
        check(check_update("WINNT_x86_64-msvc-x64", ini,
                           DIST / (windows + ".complete.mar"), version), build, "Build")
    print(f"Validated {version}: engine {build[0]}, build {build[1]}")


if __name__ == "__main__":
    main()
