import pytest
from src.cli import app, desensitize_string, process_log_content
from typer.testing import CliRunner
import json
import tempfile
import os

runner = CliRunner()


def test_cli_app_exists():
    assert app is not None


def test_phone_desensitization():
    assert desensitize_string("我的手机号是13812345678") == "我的手机号是138****5678"


def test_phone_desensitization_with_boundaries():
    assert desensitize_string("13812345678") == "138****5678"
    assert desensitize_string("电话:13987654321,请联系") == "电话:139****4321,请联系"


def test_no_tracking_id_match():
    tracking_id = "tracking_123456789012"
    assert desensitize_string(tracking_id) == tracking_id
    assert desensitize_string("user_13812345678") == "user_13812345678"


def test_nested_json_desensitization():
    test_data = {
        "user": {
            "name": "张三",
            "phone": "13812345678",
            "contacts": [
                {"name": "李四", "phone": "13987654321"},
                {"name": "王五", "phone": "15011112222"}
            ]
        },
        "tracking_id": "track_123456789012"
    }
    content = json.dumps(test_data)
    processed = process_log_content(content)
    result = json.loads(processed)
    
    assert result["user"]["phone"] == "138****5678"
    assert result["user"]["contacts"][0]["phone"] == "139****4321"
    assert result["user"]["contacts"][1]["phone"] == "150****2222"
    assert result["tracking_id"] == "track_123456789012"


def test_cli_dry_run():
    with tempfile.NamedTemporaryFile(mode='w', suffix='.json', delete=False, encoding='utf-8') as f:
        f.write('{"phone": "13812345678"}')
        temp_file = f.name
    
    try:
        result = runner.invoke(app, ["desensitize-log", temp_file, "--dry-run"])
        assert result.exit_code == 0
        assert "138****5678" in result.stdout
    finally:
        os.unlink(temp_file)


def test_cli_output_to_new_file():
    with tempfile.NamedTemporaryFile(mode='w', suffix='.json', delete=False, encoding='utf-8') as f:
        f.write('{"phone": "13812345678", "tracking_id": "track_123456789012"}')
        temp_input = f.name
    
    temp_output = temp_input + ".out"
    
    try:
        result = runner.invoke(app, ["desensitize-log", temp_input, "--output-file", temp_output])
        assert result.exit_code == 0
        
        with open(temp_output, 'r', encoding='utf-8') as f:
            output_data = json.load(f)
            assert output_data["phone"] == "138****5678"
            assert output_data["tracking_id"] == "track_123456789012"
    finally:
        if os.path.exists(temp_input):
            os.unlink(temp_input)
        if os.path.exists(temp_output):
            os.unlink(temp_output)


def test_email_desensitization():
    assert desensitize_string("我的邮箱是test@example.com") == "我的邮箱是tes****@example.com"
    assert desensitize_string("邮箱:user.name@domain.co.uk") == "邮箱:use****@domain.co.uk"


def test_nested_json_with_email():
    test_data = {
        "user": {
            "name": "张三",
            "phone": "13812345678",
            "email": "zhangsan@test.com",
            "contacts": [
                {"name": "李四", "phone": "13987654321", "email": "lisi@example.org"},
                {"name": "王五", "phone": "15011112222", "email": "wangwu@mail.net"}
            ]
        }
    }
    content = json.dumps(test_data)
    processed = process_log_content(content)
    result = json.loads(processed)
    
    assert result["user"]["phone"] == "138****5678"
    assert result["user"]["email"] == "zha****@test.com"
    assert result["user"]["contacts"][0]["phone"] == "139****4321"
    assert result["user"]["contacts"][0]["email"] == "lis****@example.org"
    assert result["user"]["contacts"][1]["phone"] == "150****2222"
    assert result["user"]["contacts"][1]["email"] == "wan****@mail.net"


def test_file_not_exists_exit_code():
    non_existent_file = "non_existent_file_12345.json"
    result = runner.invoke(app, ["desensitize-log", non_existent_file])
    assert result.exit_code == 1
    assert "不存在" in result.stderr


def test_failure_does_not_override_original_file():
    original_content = '{"phone": "13812345678", "email": "test@example.com"}'
    
    with tempfile.NamedTemporaryFile(mode='w', suffix='.json', delete=False, encoding='utf-8') as f:
        f.write(original_content)
        temp_file = f.name
    
    try:
        with open(temp_file, 'r', encoding='utf-8') as f:
            before_content = f.read()
        
        os.chmod(temp_file, 0o444)
        
        result = runner.invoke(app, ["desensitize-log", temp_file])
        
        assert result.exit_code == 1
        
        with open(temp_file, 'r', encoding='utf-8') as f:
            after_content = f.read()
        
        assert after_content == before_content
    finally:
        os.chmod(temp_file, 0o666)
        if os.path.exists(temp_file):
            os.unlink(temp_file)
