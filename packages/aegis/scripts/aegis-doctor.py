#!/usr/bin/env python3
"""Verify an installed Aegis Method Pack for DeepSeek Harness (DSH).

The doctor checks skill discovery surfaces, DSH adapter assets, and project
workspace support without writing a live docs/aegis workspace into the method
pack repository.
"""

from __future__ import annotations

import argparse
import json
import os
import subprocess
import sys
import tempfile
from pathlib import Path


STALE_USING_AEGIS_PATTERNS = (
    "brainstorming item 8",
    "If `docs/aegis/` missing → create now",
)

REQUIRED_USING_AEGIS_PATTERNS = (
    "Spec Brief or Design Spec only",
    "Bug, failure, regression, or unexpected behavior routes to",
    "Workspace support is lazy",
    "configured Aegis workspace support",
)

TRIGGER_HEALTH_LAYERS = (
    "install/version",
    "host discovery",
    "activation/bootstrap",
    "using-aegis router entry",
    "task-to-skill routing",
    "skill execution depth",
    "context pressure and re-entry",
    "false-positive over-triggering",
)

DSH_PROFILE = "dsh"


class DoctorError(Exception):
    pass


def normalize_discovery_name_prefix(value: str | None) -> str:
    if value is None:
        return ""
    if "\0" in value or "/" in value or "\\" in value:
        raise DoctorError("discovery name prefix must not contain path separators")
    if value in {".", ".."}:
        raise DoctorError("discovery name prefix must not be a relative path segment")
    return value


def discovery_name_policy(prefix: str, *, canonical_source: bool = False) -> str:
    if canonical_source:
        return "canonical-source"
    if prefix:
        return f"prefix:{prefix}"
    return "identity"


def discovery_skill_dir_name(skill_name: str, prefix: str) -> str:
    return f"{prefix}{skill_name}"


def file_content_matches(current: Path, expected: Path) -> bool:
    try:
        return current.read_text(encoding="utf-8") == expected.read_text(encoding="utf-8")
    except OSError as exc:
        raise DoctorError(f"cannot compare discovery content: {exc}") from exc


def default_config_path() -> Path:
    return Path.home() / ".config" / "aegis" / "config.toml"


def default_dsh_profile_dir() -> Path:
    return Path.home() / ".dsh" / "profiles" / "desktop"


def load_json_object(path: Path, label: str) -> dict[str, object]:
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        raise DoctorError(f"cannot parse {label} {path}: {exc}") from exc
    if not isinstance(data, dict):
        raise DoctorError(f"{label} must be a JSON object: {path}")
    return data


def validate_dsh_profile(profile_dir: Path) -> dict[str, object]:
    if not profile_dir.is_dir():
        raise DoctorError(f"DSH profile directory does not exist: {profile_dir}")
    pkg_path = profile_dir / "package.json"
    if not pkg_path.is_file():
        raise DoctorError(f"DSH profile package.json is missing: {pkg_path}")

    package_data = load_json_object(pkg_path, "DSH profile package.json")
    dsh_section = package_data.get("dsh")
    profile_section = dsh_section.get("profile") if isinstance(dsh_section, dict) else None
    bundles = profile_section.get("bundles") if isinstance(profile_section, dict) else None
    deps = package_data.get("dependencies")

    in_bundles = isinstance(bundles, list) and "aegis" in bundles
    in_deps = isinstance(deps, dict) and "aegis" in deps
    if not (in_bundles or in_deps):
        raise DoctorError(
            f'DSH profile does not register "aegis" in dsh.profile.bundles or dependencies: {pkg_path}'
        )

    patch_path = profile_dir / "cordis.patch.yml"
    patch_configured = False
    if patch_path.is_file():
        try:
            patch_configured = "aegis-method-pack" in patch_path.read_text(encoding="utf-8")
        except OSError as exc:
            raise DoctorError(f"cannot read {patch_path}: {exc}") from exc

    return {
        "profileDir": profile_dir.as_posix(),
        "registeredInBundles": in_bundles,
        "registeredInDependencies": in_deps,
        "dependencySpec": deps.get("aegis") if isinstance(deps, dict) else None,
        "cordisPatchExists": patch_path.is_file(),
        "cordisPatchConfigured": patch_configured,
    }


# Keys accepted by the `aegis-method-pack` Cordis config. Must stay aligned
# with buildConfigSchema() in extensions/dsh/index.js.
AEGIS_CONFIG_ENUMS = {
    "activationMode": ("auto", "explicit"),
    "tddMode": ("auto", "off"),
}
AEGIS_CONFIG_BOOLEANS = (
    "compactBootstrap",
    "filterSkillsInExcludedSessions",
    "hideUsingAegisInAuto",
)
AEGIS_CONFIG_LISTS = (
    "excludeSkills",
    "excludeSessionPrefixes",
    "excludeWorkspaces",
)
AEGIS_CONFIG_NUMBERS = ("sectionOrder",)
AEGIS_CONFIG_KEYS = (
    frozenset(AEGIS_CONFIG_ENUMS)
    | frozenset(AEGIS_CONFIG_BOOLEANS)
    | frozenset(AEGIS_CONFIG_LISTS)
    | frozenset(AEGIS_CONFIG_NUMBERS)
)


def _strip_inline_comment(value: str) -> str:
    """Drop a trailing `# comment` while keeping `#` inside quoted strings."""
    in_single = in_double = False
    for idx, ch in enumerate(value):
        if ch == "'" and not in_double:
            in_single = not in_single
        elif ch == '"' and not in_single:
            in_double = not in_double
        elif ch == "#" and not in_single and not in_double:
            return value[:idx]
    return value


def _coerce_scalar(raw: str) -> object:
    token = _strip_inline_comment(raw).strip()
    if not token:
        return None
    if (token.startswith('"') and token.endswith('"')) or (
        token.startswith("'") and token.endswith("'")
    ):
        return token[1:-1]
    low = token.lower()
    if low in ("true", "false"):
        return low == "true"
    try:
        return int(token)
    except ValueError:
        return token


def parse_aegis_patch_config(patch_path: Path) -> dict[str, object]:
    """Extract the `aegis-method-pack` config block from a cordis.patch.yml.

    Zero-dependency indentation parser: it covers only the scalar keys and
    one-level string lists this plugin's schema actually uses. Anything more
    exotic (nested maps, flow collections) is intentionally out of scope.
    """
    lines = patch_path.read_text(encoding="utf-8").splitlines()
    config: dict[str, object] = {}
    in_block = False
    config_indent: int | None = None
    current_list_key: str | None = None
    for raw_line in lines:
        if not raw_line.strip() or raw_line.lstrip().startswith("#"):
            continue
        indent = len(raw_line) - len(raw_line.lstrip(" "))
        stripped = raw_line.strip()
        if indent == 0:
            if stripped.startswith("- id:"):
                in_block = "aegis-method-pack" in stripped
            elif in_block:
                in_block = False
            config_indent = None
            current_list_key = None
            continue
        if not in_block:
            continue
        # Locate the block's `config:` map; only its children are real settings.
        if config_indent is None:
            if stripped == "config:":
                config_indent = indent
            continue
        if indent <= config_indent:
            # A sibling of `config:` (e.g. `name:`) or block boundary.
            current_list_key = None
            continue
        if stripped.startswith("- "):
            if current_list_key is not None:
                config.setdefault(current_list_key, []).append(
                    _coerce_scalar(stripped[2:])
                )
            continue
        current_list_key = None
        if ":" not in stripped:
            continue
        key, _, value = stripped.partition(":")
        key = key.strip()
        token = _coerce_scalar(value)
        if token is None:
            config[key] = []
            current_list_key = key
        else:
            config[key] = token
    return config


def validate_aegis_config(config: dict[str, object], profile_dir: Path) -> dict[str, object]:
    """Validate parsed aegis config; return structured findings (never raises)."""
    unknown_keys = sorted(k for k in config if k not in AEGIS_CONFIG_KEYS)
    invalid_enums: list[str] = []
    invalid_bools: list[str] = []
    invalid_numbers: list[str] = []
    invalid_lists: list[str] = []
    missing_workspaces: list[str] = []

    for key, allowed in AEGIS_CONFIG_ENUMS.items():
        if key in config and config[key] not in allowed:
            invalid_enums.append(f"{key}={config[key]!r}")
    for key in AEGIS_CONFIG_BOOLEANS:
        if key in config and not isinstance(config[key], bool):
            invalid_bools.append(f"{key}={config[key]!r}")
    for key in AEGIS_CONFIG_NUMBERS:
        if key in config and not isinstance(config[key], int):
            invalid_numbers.append(f"{key}={config[key]!r}")
    for key in AEGIS_CONFIG_LISTS:
        if key in config and (
            not isinstance(config[key], list)
            or not all(isinstance(item, str) and item for item in config[key])
        ):
            invalid_lists.append(key)

    for raw_ws in config.get("excludeWorkspaces", []) or []:
        candidate = Path(str(raw_ws)).expanduser()
        if not candidate.is_absolute():
            candidate = (profile_dir / candidate).resolve()
        if not candidate.is_dir():
            missing_workspaces.append(str(raw_ws))

    errors = (
        [f"unknown config key: {k}" for k in unknown_keys]
        + [f"invalid enum {e}" for e in invalid_enums]
        + [f"non-boolean {b}" for b in invalid_bools]
        + [f"non-integer {n}" for n in invalid_numbers]
        + [f"malformed list {k}" for k in invalid_lists]
        + [f"excludeWorkspaces path not found: {w}" for w in missing_workspaces]
    )
    return {
        "valid": not errors,
        "parsedKeys": sorted(config.keys()),
        "unknownKeys": unknown_keys,
        "missingWorkspaces": missing_workspaces,
        "errors": errors,
    }


def method_pack_root() -> Path:
    return Path(__file__).resolve().parent.parent


def toml_string(value: str) -> str:
    return json.dumps(value)


def write_text_lf(path: Path, content: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("w", encoding="utf-8", newline="\n") as handle:
        handle.write(content)


def read_config(path: Path) -> dict[str, str]:
    if not path.is_file():
        return {}

    config: dict[str, str] = {}
    for raw_line in path.read_text(encoding="utf-8").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        key = key.strip()
        value = value.strip()
        if value.startswith('"') and value.endswith('"'):
            try:
                config[key] = json.loads(value)
            except json.JSONDecodeError:
                config[key] = value.strip('"')
        else:
            config[key] = value
    return config


def normalized_activation_mode(value: str | None) -> str:
    return value if value in {"auto", "explicit"} else "auto"


def normalized_tdd_mode(value: str | None) -> str:
    return value if value in {"auto", "off"} else "off"


def existing_activation_mode(path: Path) -> str:
    return normalized_activation_mode(read_config(path).get("activation_mode"))


def existing_tdd_mode(path: Path) -> str:
    return normalized_tdd_mode(read_config(path).get("tdd_mode"))


def write_config(
    path: Path,
    root: Path,
    helper: Path,
    activation_mode: str | None = None,
    tdd_mode: str | None = None,
) -> None:
    mode = normalized_activation_mode(activation_mode or existing_activation_mode(path))
    tdd = normalized_tdd_mode(tdd_mode or existing_tdd_mode(path))
    content = (
        "# Aegis user-local configuration\n"
        f"activation_mode = {toml_string(mode)}\n"
        f"tdd_mode = {toml_string(tdd)}\n"
        f"method_pack_root = {toml_string(root.as_posix())}\n"
        f"workspace_helper = {toml_string(helper.as_posix())}\n"
    )
    write_text_lf(path, content)


def config_status(path: Path, root: Path, helper: Path) -> str:
    config = read_config(path)
    if not config:
        return "missing"
    tdd_value = config.get("tdd_mode")
    if (
        config.get("activation_mode") in {"auto", "explicit"}
        and (tdd_value is None or tdd_value in {"auto", "off"})
        and Path(config.get("method_pack_root", "")).expanduser() == root
        and Path(config.get("workspace_helper", "")).expanduser() == helper
    ):
        return "configured"
    return "partial"


def resolve_workspace_helper(config_path: Path) -> tuple[Path, str]:
    env_helper = os.environ.get("AEGIS_WORKSPACE_HELPER")
    if env_helper:
        helper = Path(env_helper).expanduser()
        if helper.is_file():
            return helper, "env"

    config = read_config(config_path)
    configured_helper = config.get("workspace_helper")
    if configured_helper:
        helper = Path(configured_helper).expanduser()
        if helper.is_file():
            return helper, "config"

    installed_helper = method_pack_root() / "scripts" / "aegis-workspace.py"
    if installed_helper.is_file():
        return installed_helper, "installed-method-pack"

    cwd_helper = Path.cwd() / "scripts" / "aegis-workspace.py"
    if cwd_helper.is_file():
        return cwd_helper, "current-repo"

    raise DoctorError(
        "Aegis workspace helper unavailable. Set AEGIS_WORKSPACE_HELPER or run "
        "aegis-doctor.py --write-config from an installed Aegis Method Pack."
    )


def helper_path_result(args: argparse.Namespace) -> dict[str, object]:
    config_path = Path(args.config).expanduser() if args.config else default_config_path()
    helper, source = resolve_workspace_helper(config_path)
    helper_posix = helper.as_posix()
    return {
        "ok": True,
        "command": "helper-path",
        "workspaceHelper": helper_posix,
        "source": source,
        "configPath": config_path.as_posix(),
        "targetProjectRootArgument": "--root <target-project-root>",
        "shellHint": f"python {json.dumps(helper_posix)} check --root <target-project-root>",
        "note": (
            "The Aegis workspace helper belongs to the installed method-pack root; "
            "the target project is passed separately via --root."
        ),
    }


def activation_mode_result(args: argparse.Namespace) -> dict[str, object]:
    root = method_pack_root()
    helper = root / "scripts" / "aegis-workspace.py"
    config_path = Path(args.config).expanduser() if args.config else default_config_path()
    mode = normalized_activation_mode(args.mode)
    if args.mode != mode:
        raise DoctorError("activation-mode requires one of: auto, explicit")
    if not helper.is_file():
        raise DoctorError(f"Aegis workspace helper unavailable: {helper}")
    write_config(config_path, root, helper, mode)
    return {
        "ok": True,
        "command": "activation-mode",
        "activationMode": mode,
        "configPath": config_path.as_posix(),
        "methodPackRoot": root.as_posix(),
        "workspaceHelper": helper.as_posix(),
        "restartRequired": True,
        "note": (
            "Activation mode is read by DSH bootstrap/profile setup (unless overridden in "
            "cordis.patch.yml). Restart DSH for the change to take effect."
        ),
    }


def tdd_mode_result(args: argparse.Namespace) -> dict[str, object]:
    root = method_pack_root()
    helper = root / "scripts" / "aegis-workspace.py"
    config_path = Path(args.config).expanduser() if args.config else default_config_path()
    mode = normalized_tdd_mode(args.mode)
    if args.mode != mode:
        raise DoctorError("tdd-mode requires one of: auto, off")
    if not helper.is_file():
        raise DoctorError(f"Aegis workspace helper unavailable: {helper}")
    write_config(config_path, root, helper, tdd_mode=mode)
    return {
        "ok": True,
        "command": "tdd-mode",
        "tddMode": mode,
        "configPath": config_path.as_posix(),
        "methodPackRoot": root.as_posix(),
        "workspaceHelper": helper.as_posix(),
        "restartRequired": True,
        "note": (
            "TDD mode controls automatic test-first discipline only; "
            "verification-before-completion still applies."
        ),
    }


def run_helper(helper: Path) -> None:
    with tempfile.TemporaryDirectory(prefix="aegis-doctor-") as tmp:
        target = Path(tmp) / "target-project"
        target.mkdir()
        init = subprocess.run(
            [sys.executable, str(helper), "init", "--root", str(target)],
            text=True,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            check=False,
        )
        if init.returncode != 0:
            raise DoctorError(
                "workspace init failed: "
                + (init.stderr.strip() or init.stdout.strip() or str(init.returncode))
            )

        check = subprocess.run(
            [sys.executable, str(helper), "check", "--root", str(target)],
            text=True,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            check=False,
        )
        if check.returncode != 0:
            raise DoctorError(
                "workspace check failed: "
                + (check.stderr.strip() or check.stdout.strip() or str(check.returncode))
            )


def check_using_aegis_hot_path(path: Path) -> None:
    text = path.read_text(encoding="utf-8")
    folded = text.lower()
    for pattern in REQUIRED_USING_AEGIS_PATTERNS:
        if pattern.lower() not in folded:
            raise DoctorError(f"using-aegis hot path missing current pattern: {pattern}")
    for pattern in STALE_USING_AEGIS_PATTERNS:
        if pattern.lower() in folded:
            raise DoctorError(f"using-aegis hot path contains stale pattern: {pattern}")


def classify_discovery_root(
    discovery_root: Path,
    skills: Path,
    *,
    discovery_name_prefix: str | None = None,
) -> dict[str, str]:
    if not discovery_root.is_dir():
        raise DoctorError(f"discovery root is not a directory: {discovery_root}")
    name_prefix = normalize_discovery_name_prefix(discovery_name_prefix)

    try:
        if discovery_root.resolve() == skills.resolve():
            return {
                "expectedDiscoveryShape": "method-pack-skills-root",
                "discoveryShapeStatus": "current",
                "compatibilityExposureStatus": "canonical-source",
                "discoveryNamePolicy": discovery_name_policy(
                    name_prefix,
                    canonical_source=True,
                ),
                "discoveryNamePrefix": name_prefix,
            }
    except OSError as exc:
        raise DoctorError(f"cannot resolve discovery root: {exc}") from exc

    missing: list[str] = []
    stale: list[str] = []
    for skill_dir in sorted(skills.iterdir()):
        if not skill_dir.is_dir():
            continue
        expected_skill = skill_dir / "SKILL.md"
        if not expected_skill.is_file():
            continue
        target_name = discovery_skill_dir_name(skill_dir.name, name_prefix)
        candidate_skill = discovery_root / target_name / "SKILL.md"
        if not candidate_skill.is_file():
            missing.append(target_name)
            continue
        if not file_content_matches(candidate_skill, expected_skill):
            stale.append(target_name)

    if missing:
        joined = ", ".join(missing)
        prefix_detail = f" using name prefix {name_prefix!r}" if name_prefix else ""
        raise DoctorError(
            "discovery root does not expose the expected direct-child skill directories"
            + prefix_detail
            + ": "
            + joined
        )
    if stale:
        joined = ", ".join(stale)
        raise DoctorError(
            "stale compatibility exposure detected; direct-child skill copies differ from the canonical skills tree: "
            + joined
        )

    return {
        "expectedDiscoveryShape": (
            "prefixed-direct-child-skill-directories"
            if name_prefix
            else "direct-child-skill-directories"
        ),
        "discoveryShapeStatus": "current",
        "compatibilityExposureStatus": "generated-copy-view-current",
        "discoveryNamePolicy": discovery_name_policy(name_prefix),
        "discoveryNamePrefix": name_prefix,
    }


def perform_check(args: argparse.Namespace) -> dict[str, object]:
    root = method_pack_root()
    skills = root / "skills"
    helper = root / "scripts" / "aegis-workspace.py"
    dsh_dir = root / "extensions" / "dsh"
    discipline_ref = skills / "using-aegis" / "references" / "skill-discipline.md"
    dsh_tools_ref = skills / "using-aegis" / "references" / "dsh-tools.md"
    config_path = Path(args.config).expanduser() if args.config else default_config_path()

    checks: list[dict[str, object]] = []

    def record(name: str, ok: bool, detail: str) -> None:
        checks.append({"name": name, "ok": ok, "detail": detail})
        if not ok:
            raise DoctorError(detail)

    record("method-pack-root", root.is_dir(), str(root))
    record("skills-directory", skills.is_dir(), str(skills))
    # Dynamic scan: every skill directory must carry a SKILL.md, so newly added
    # skills enter the doctor check set without touching a hardcoded list.
    skill_dirs = (
        sorted(entry.name for entry in skills.iterdir() if entry.is_dir())
        if skills.is_dir()
        else []
    )
    for skill in skill_dirs:
        record(
            f"skill:{skill}",
            (skills / skill / "SKILL.md").is_file(),
            str(skills / skill / "SKILL.md"),
        )
    record("workspace-helper", helper.is_file(), str(helper))
    record(
        "dsh-adapter-entry",
        (dsh_dir / "index.js").is_file()
        and (dsh_dir / "bootstrap.js").is_file()
        and (dsh_dir / "cordis.patch.yml").is_file(),
        str(dsh_dir),
    )
    record("trigger-health-reference", discipline_ref.is_file(), str(discipline_ref))
    record("dsh-tools-reference", dsh_tools_ref.is_file(), str(dsh_tools_ref))

    check_using_aegis_hot_path(skills / "using-aegis" / "SKILL.md")
    checks.append(
        {
            "name": "using-aegis-hot-path-current",
            "ok": True,
            "detail": "current hot path patterns present and stale patterns absent",
        }
    )

    discovery_result: dict[str, str] = {}
    if args.discovery_root:
        discovery_root = Path(args.discovery_root).expanduser()
        discovery_result = classify_discovery_root(
            discovery_root,
            skills,
            discovery_name_prefix=args.discovery_name_prefix,
        )
        checks.append(
            {
                "name": "discovery-root-current",
                "ok": True,
                "detail": str(discovery_root),
            }
        )
        checks.append(
            {
                "name": "discovery-shape-status",
                "ok": True,
                "detail": (
                    f"{discovery_result['expectedDiscoveryShape']} / "
                    f"{discovery_result['compatibilityExposureStatus']}"
                ),
            }
        )

    host_profile_result: dict[str, object] | None = None
    if args.host_profile == DSH_PROFILE:
        profile_dir = (
            Path(args.dsh_profile_dir).expanduser().resolve()
            if args.dsh_profile_dir
            else default_dsh_profile_dir().resolve()
        )
        dsh_profile = validate_dsh_profile(profile_dir)
        checks.append(
            {
                "name": "dsh-profile-registration",
                "ok": True,
                "detail": profile_dir.as_posix(),
            }
        )

        # Validate the aegis config block inside cordis.patch.yml so a typo or
        # invalid enum cannot silently disable an exclusion (the dsh.2 bug class).
        patch_path = profile_dir / "cordis.patch.yml"
        if patch_path.is_file() and dsh_profile.get("cordisPatchConfigured"):
            aegis_config = parse_aegis_patch_config(patch_path)
            config_report = validate_aegis_config(aegis_config, profile_dir)
            structural_errors = [
                err for err in config_report["errors"] if "path not found" not in err
            ]
            record(
                "dsh-config-validity",
                not structural_errors,
                "; ".join(structural_errors) or "aegis config keys and value types valid",
            )
            # Missing workspace dirs are advisory: the path may simply live on
            # another machine or an unmounted drive, so they must not fail doctor.
            if config_report["missingWorkspaces"]:
                checks.append(
                    {
                        "name": "dsh-config-workspace-paths",
                        "ok": True,
                        "detail": (
                            "advisory: excludeWorkspaces paths not present on this host: "
                            + ", ".join(config_report["missingWorkspaces"])
                        ),
                    }
                )
            dsh_profile["aegisConfig"] = config_report

        host_profile_result = {
            "hostProfile": DSH_PROFILE,
            "dshProfile": dsh_profile,
        }

    record(
        "no-live-workspace-in-method-pack",
        not (root / "docs" / "aegis").exists(),
        "Aegis Method Pack repository must not ship docs/aegis",
    )

    run_helper(helper)
    checks.append(
        {
            "name": "workspace-helper-temp-target",
            "ok": True,
            "detail": "init/check passed in a temporary target project",
        }
    )

    if args.write_config:
        write_config(config_path, root, helper)
    status = config_status(config_path, root, helper)

    result: dict[str, object] = {
        "ok": True,
        "command": "check",
        "methodPackRoot": root.as_posix(),
        "workspaceSupport": "available",
        "configPath": config_path.as_posix(),
        "configStatus": status,
        "tddMode": existing_tdd_mode(config_path),
        "triggerHealth": {
            "baseline": discipline_ref.as_posix(),
            "layers": list(TRIGGER_HEALTH_LAYERS),
            "note": "If expected skills do not trigger, diagnose the trigger chain before broadening skill wording.",
        },
        "checks": checks,
    }
    if args.discovery_root:
        result.update(discovery_result)
    if host_profile_result is not None:
        result.update(host_profile_result)
    return result


def print_text(result: dict[str, object]) -> None:
    if result.get("command") == "helper-path":
        print(f"Aegis workspace helper path: {result['workspaceHelper']}")
        print(f"Source: {result['source']}")
        print(f"Config path: {result['configPath']}")
        print(f"Target project argument: {result['targetProjectRootArgument']}")
        print(f"Shell hint: {result['shellHint']}")
        print(result["note"])
        return

    if result.get("command") == "activation-mode":
        print(f"Aegis activation mode set to {result['activationMode']}.")
        print(f"Config path: {result['configPath']}")
        print("Restart DSH for the change to take effect.")
        return

    if result.get("command") == "tdd-mode":
        print(f"Aegis TDD mode set to {result['tddMode']}.")
        print(f"Config path: {result['configPath']}")
        print("Restart DSH for the change to take effect.")
        print("TDD mode controls automatic test-first discipline; verification-before-completion still applies.")
        return

    print("Aegis doctor check passed.")
    print(f"Method pack root: {result['methodPackRoot']}")
    print(f"Project workspace support: {result['workspaceSupport']}")
    print(f"Config status: {result['configStatus']} ({result['configPath']})")
    print(f"TDD mode: {result['tddMode']}")
    if "expectedDiscoveryShape" in result:
        print(f"Expected discovery shape: {result['expectedDiscoveryShape']}")
        print(f"Discovery shape status: {result['discoveryShapeStatus']}")
        print(f"Compatibility exposure status: {result['compatibilityExposureStatus']}")
        print(f"Discovery name policy: {result['discoveryNamePolicy']}")
    if result.get("hostProfile") == DSH_PROFILE:
        dsh_profile = result.get("dshProfile", {})
        print(f"Host profile: {result['hostProfile']}")
        if isinstance(dsh_profile, dict):
            print(f"DSH profile dir: {dsh_profile.get('profileDir')}")
            print(f"DSH cordis.patch.yml configured: {dsh_profile.get('cordisPatchConfigured')}")
    trigger_health = result.get("triggerHealth", {})
    if isinstance(trigger_health, dict):
        print(f"Trigger health baseline: {trigger_health.get('baseline')}")
        print("Trigger health layers: " + ", ".join(trigger_health.get("layers", [])))
    for check in result["checks"]:
        item = check  # type: ignore[assignment]
        print(f"- {item['name']}: ok")


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description="Verify Aegis Method Pack skill, DSH adapter, and project workspace support."
    )
    parser.add_argument(
        "command",
        nargs="?",
        choices=("check", "helper-path", "activation-mode", "tdd-mode"),
        default="check",
        help="command to run; default is check",
    )
    parser.add_argument("mode", nargs="?", help="mode for activation-mode or tdd-mode commands")
    parser.add_argument("--json", action="store_true", help="emit machine-readable JSON")
    parser.add_argument("--config", help="config path; defaults to ~/.config/aegis/config.toml")
    parser.add_argument(
        "--discovery-root",
        help="optional host skill discovery directory; verifies canonical or direct-child exposure",
    )
    parser.add_argument(
        "--discovery-name-prefix",
        default="",
        help="optional direct-child skill directory name prefix, such as aegis-",
    )
    parser.add_argument(
        "--write-config",
        action="store_true",
        help="write method_pack_root and workspace_helper into the config path",
    )
    parser.add_argument(
        "--host-profile",
        choices=(DSH_PROFILE,),
        help="optional host-native verification profile (dsh)",
    )
    parser.add_argument(
        "--dsh-profile-dir",
        help="DSH profile directory to verify with --host-profile dsh (defaults to ~/.dsh/profiles/desktop)",
    )
    return parser


def main(argv: list[str] | None = None) -> int:
    parser = build_parser()
    args = parser.parse_args(argv)
    try:
        if args.dsh_profile_dir and (args.command != "check" or args.host_profile != DSH_PROFILE):
            raise DoctorError("--dsh-profile-dir requires the check command with --host-profile dsh")
        if args.command == "helper-path":
            if args.mode:
                raise DoctorError("mode is only valid with activation-mode or tdd-mode commands")
            result = helper_path_result(args)
        elif args.command == "activation-mode":
            result = activation_mode_result(args)
        elif args.command == "tdd-mode":
            result = tdd_mode_result(args)
        else:
            if args.mode:
                raise DoctorError("mode is only valid with activation-mode or tdd-mode commands")
            result = perform_check(args)
    except DoctorError as exc:
        failure = {"ok": False, "error": str(exc)}
        if args.json:
            print(json.dumps(failure, indent=2, ensure_ascii=False))
        else:
            print(f"Aegis doctor check failed: {exc}", file=sys.stderr)
        return 1

    if args.json:
        print(json.dumps(result, indent=2, ensure_ascii=False))
    else:
        print_text(result)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
