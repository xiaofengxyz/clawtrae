import os
import re
import sys
import json
from pathlib import Path

import typer
from typing_extensions import Annotated

app = typer.Typer()
check_app = typer.Typer()
app.add_typer(check_app, name="check")


def validate_version(version: str) -> tuple[bool, str]:
    pattern = r"^\d+\.\d+\.\d+(-[a-zA-Z0-9.]+)?$"
    if re.match(pattern, version):
        return True, ""
    return False, f"Invalid version format: '{version}'. Expected format: X.Y.Z or X.Y.Z-prerelease"


def check_migrations(base_path: Path) -> tuple[bool, list[str]]:
    issues = []
    migrations_dir = base_path / "migrations"
    if not migrations_dir.exists():
        issues.append(f"Migrations directory not found: {migrations_dir}")
        return False, issues
    if not migrations_dir.is_dir():
        issues.append(f"Path exists but is not a directory: {migrations_dir}")
        return False, issues
    return True, []


def check_env_vars(required_vars: list[str]) -> tuple[bool, list[str]]:
    missing = [v for v in required_vars if v not in os.environ]
    if missing:
        return False, [f"Missing required environment variable: {v}" for v in missing]
    return True, []


@app.command()
def replay(event_file: str, dry_run: bool = True):
    typer.echo(f"replay {event_file} dry_run={dry_run}")


@check_app.command("run")
def check_run(
    ctx: typer.Context,
    version: Annotated[
        str,
        typer.Option("--version", help="Expected version number to validate against (X.Y.Z format)")
    ] = None,
    migrations: Annotated[
        bool,
        typer.Option("--migrations", help="Check if migrations directory exists")
    ] = False,
    env_vars: Annotated[
        str,
        typer.Option("--env-vars", help="Comma-separated list of required environment variable names")
    ] = None,
    json_output: Annotated[
        bool,
        typer.Option("--json", help="Output results as JSON report")
    ] = False,
    base_path: Annotated[
        Path,
        typer.Option("--base-path", help="Base path for migrations directory check")
    ] = Path("."),
):
    results = {
        "version": {"passed": True, "message": ""},
        "migrations": {"passed": True, "message": ""},
        "env_vars": {"passed": True, "message": ""},
    }
    all_passed = True

    if version is not None:
        valid, msg = validate_version(version)
        results["version"]["passed"] = valid
        results["version"]["message"] = msg if not valid else f"Version {version} is valid"
        if not valid:
            all_passed = False

    if migrations:
        passed, issues = check_migrations(base_path)
        results["migrations"]["passed"] = passed
        if issues:
            results["migrations"]["message"] = "; ".join(issues)
            all_passed = False
        else:
            results["migrations"]["message"] = "Migrations directory exists"

    if env_vars:
        required_list = [v.strip() for v in env_vars.split(",") if v.strip()]
        passed, issues = check_env_vars(required_list)
        results["env_vars"]["passed"] = passed
        if issues:
            results["env_vars"]["message"] = "; ".join(issues)
            all_passed = False
        else:
            results["env_vars"]["message"] = f"All required environment variables present: {required_list}"

    if json_output:
        output = {
            "success": all_passed,
            "checks": results,
        }
        typer.echo(json.dumps(output, indent=2, sort_keys=True))
    else:
        for check_name, result in results.items():
            status = "PASS" if result["passed"] else "FAIL"
            typer.echo(f"[{status}] {check_name}: {result['message']}")

    if not all_passed:
        raise typer.Exit(code=1)


if __name__ == "__main__":
    app()