from src.cli import app, validate_version, check_migrations, check_env_vars


def test_cli_app_exists():
    assert app is not None


def test_validate_version_valid():
    assert validate_version("1.0.0") == (True, "")
    assert validate_version("0.1.0") == (True, "")
    assert validate_version("10.20.30") == (True, "")


def test_validate_version_invalid():
    assert validate_version("invalid")[0] is False
    assert validate_version("1.0")[0] is False
    assert validate_version("v1.0.0")[0] is False
    assert validate_version("1.0.0.0")[0] is False


def test_check_migrations_missing(tmp_path):
    passed, issues = check_migrations(tmp_path)
    assert passed is False
    assert len(issues) > 0


def test_check_migrations_exists(tmp_path):
    migrations_dir = tmp_path / "migrations"
    migrations_dir.mkdir()
    passed, issues = check_migrations(tmp_path)
    assert passed is True
    assert len(issues) == 0


def test_check_env_vars_missing(monkeypatch):
    monkeypatch.delenv("NON_EXISTENT_VAR", raising=False)
    passed, issues = check_env_vars(["NON_EXISTENT_VAR"])
    assert passed is False
    assert len(issues) == 1


def test_check_env_vars_present(monkeypatch):
    monkeypatch.setenv("TEST_VAR", "value")
    passed, issues = check_env_vars(["TEST_VAR"])
    assert passed is True
    assert len(issues) == 0