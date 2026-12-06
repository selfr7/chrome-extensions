#!/usr/bin/env python3
"""把每个顶层 Chrome 插件目录打成可单独下载的 zip。

压缩包命名为 ``<目录名>-v<manifest 版本>.zip``，解压后是同名文件夹，
可在 chrome://extensions 里用「加载已解压的扩展程序」直接安装。
``.DS_Store``、``Thumbs.db``、``.git`` 等杂项不会打进包里。

用法（仓库根目录）::

    python3 scripts/package-extensions.py
    python3 scripts/package-extensions.py weread-ai-companion
    python3 scripts/package-extensions.py weread-ai-companion --expect-version 0.4.0
"""

from __future__ import annotations

import argparse
import json
import sys
import zipfile
from pathlib import Path

# 仓库根目录里这些文件夹不是插件，扫描时跳过。
REPO_SKIP_DIRS = {
    ".git",
    ".github",
    "dist",
    "scripts",
    "node_modules",
}
# 插件目录内部不打进 zip 的目录与文件。
PACK_SKIP_DIRS = {
    ".git",
    ".svn",
    ".hg",
    "__MACOSX",
    "__pycache__",
    "node_modules",
}
JUNK_FILE_NAMES = {
    ".DS_Store",
    "Thumbs.db",
    "desktop.ini",
}


def repo_root_from_script() -> Path:
    return Path(__file__).resolve().parent.parent


def is_excluded(relative: Path) -> bool:
    for part in relative.parts:
        if part in PACK_SKIP_DIRS or part.startswith("."):
            return True
    name = relative.name
    if name in JUNK_FILE_NAMES:
        return True
    if name.endswith((".zip", ".log", ".crx")):
        return True
    return False


def read_version(manifest_path: Path) -> str:
    try:
        data = json.loads(manifest_path.read_text(encoding="utf-8"))
    except json.JSONDecodeError as exc:
        raise SystemExit(f"无法解析 {manifest_path}: {exc}") from exc
    version = data.get("version")
    if not isinstance(version, str) or not version.strip():
        raise SystemExit(f"{manifest_path} 缺少 version 字段")
    version = version.strip()
    if version[:1].lower() == "v":
        version = version[1:]
    if not version or any(sep in version for sep in "/\\"):
        raise SystemExit(f"{manifest_path} 的 version 不能作为文件名: {version!r}")
    return version


def discover_plugins(root: Path) -> list[Path]:
    found: list[Path] = []
    for child in sorted(root.iterdir(), key=lambda path: path.name):
        if not child.is_dir():
            continue
        if child.name.startswith(".") or child.name in REPO_SKIP_DIRS:
            continue
        if (child / "manifest.json").is_file():
            found.append(child)
    return found


def iter_pack_files(plugin_dir: Path) -> list[Path]:
    files: list[Path] = []
    for path in plugin_dir.rglob("*"):
        relative = path.relative_to(plugin_dir)
        if is_excluded(relative):
            continue
        if path.is_symlink():
            print(f"跳过符号链接: {plugin_dir.name}/{relative}", file=sys.stderr)
            continue
        if path.is_file():
            files.append(path)
    if not files:
        raise SystemExit(f"{plugin_dir} 没有可打包的文件")
    return sorted(files, key=lambda path: path.relative_to(plugin_dir).as_posix())


def package_plugin(plugin_dir: Path, out_dir: Path, expect_version: str | None) -> Path:
    manifest = plugin_dir / "manifest.json"
    if not manifest.is_file():
        raise SystemExit(f"找不到插件清单: {manifest}")
    version = read_version(manifest)
    if expect_version is not None and version != expect_version:
        raise SystemExit(
            f"{plugin_dir.name} 的 manifest 版本是 {version}，与期望的 {expect_version} 不一致"
        )
    archive_name = f"{plugin_dir.name}-v{version}.zip"
    out_dir.mkdir(parents=True, exist_ok=True)
    archive_path = out_dir / archive_name
    files = iter_pack_files(plugin_dir)

    with zipfile.ZipFile(archive_path, "w", compression=zipfile.ZIP_DEFLATED) as archive:
        for path in files:
            relative = path.relative_to(plugin_dir).as_posix()
            arcname = f"{plugin_dir.name}/{relative}"
            archive.write(path, arcname)

    _verify_archive(archive_path, plugin_dir.name, version)
    print(f"已生成 {archive_path}")
    return archive_path


def _verify_archive(archive_path: Path, plugin_name: str, version: str) -> None:
    prefix = plugin_name + "/"
    with zipfile.ZipFile(archive_path) as archive:
        names = archive.namelist()
        for name in names:
            parts = Path(name).parts
            if any(part in PACK_SKIP_DIRS or part.startswith(".") or part in JUNK_FILE_NAMES for part in parts):
                raise SystemExit(f"{archive_path} 含有应排除的杂项文件: {name}")
            if Path(name).name.endswith((".zip", ".log", ".crx")):
                raise SystemExit(f"{archive_path} 含有应排除的杂项文件: {name}")
        manifest_name = f"{plugin_name}/manifest.json"
        if manifest_name not in names:
            raise SystemExit(f"{archive_path} 缺少 {manifest_name}")
        if any(not name.startswith(prefix) for name in names):
            raise SystemExit(f"{archive_path} 含有插件目录之外的路径")
        packed = json.loads(archive.read(manifest_name).decode("utf-8"))
    if packed.get("version") != version and not (
        isinstance(packed.get("version"), str) and packed["version"].lstrip("vV") == version
    ):
        raise SystemExit(f"{archive_path} 内的版本与文件名不一致")


def parse_args(argv: list[str]) -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="为每个 Chrome 插件目录生成单独的安装 zip。")
    parser.add_argument(
        "plugins",
        nargs="*",
        help="插件目录名。省略时打包根目录下全部含 manifest.json 的插件。",
    )
    parser.add_argument(
        "--expect-version",
        help="要求 manifest.json 的 version 与此一致（用于按标签发布单个插件）。",
    )
    parser.add_argument(
        "--out",
        default="dist",
        help="输出目录，相对 --root（默认 dist）。",
    )
    parser.add_argument(
        "--root",
        type=Path,
        default=None,
        help="仓库根目录。默认是本脚本所在仓库。",
    )
    return parser.parse_args(argv)


def main(argv: list[str] | None = None) -> int:
    args = parse_args(argv if argv is not None else sys.argv[1:])
    root = (args.root or repo_root_from_script()).resolve()
    if not root.is_dir():
        raise SystemExit(f"仓库根目录不存在: {root}")
    out_dir = Path(args.out)
    if not out_dir.is_absolute():
        out_dir = root / out_dir

    if args.expect_version and len(args.plugins) != 1:
        raise SystemExit("--expect-version 只能在指定一个插件目录时使用")

    if args.plugins:
        plugin_dirs = []
        for name in args.plugins:
            plugin_dir = root / name
            if not (plugin_dir / "manifest.json").is_file():
                raise SystemExit(f"不是插件目录（缺少 manifest.json）: {name}")
            plugin_dirs.append(plugin_dir)
    else:
        plugin_dirs = discover_plugins(root)
        if not plugin_dirs:
            raise SystemExit(f"{root} 下没有找到含 manifest.json 的插件目录")

    for plugin_dir in plugin_dirs:
        package_plugin(plugin_dir, out_dir, args.expect_version)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
