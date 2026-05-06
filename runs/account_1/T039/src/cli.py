import typer
import re
import json
import os
from pathlib import Path

app = typer.Typer()


@app.command()
def replay(event_file: str, dry_run: bool = True):
    typer.echo(f"replay {event_file} dry_run={dry_run}")


@app.command()
def desensitize_log(log_file: str, dry_run: bool = False, output_file: str = None):
    """日志脱敏命令 - 脱敏手机号等敏感信息"""
    input_path = Path(log_file)
    
    if not input_path.exists():
        typer.echo(f"错误: 文件 {log_file} 不存在", err=True)
        raise typer.Exit(1)
    
    try:
        with open(input_path, 'r', encoding='utf-8') as f:
            content = f.read()
        
        processed_content = process_log_content(content)
        
        if dry_run:
            typer.echo("--- 脱敏预览 ---")
            typer.echo(processed_content)
            typer.echo("--- 预览结束 ---")
            return
        
        output_path = Path(output_file) if output_file else input_path
        
        temp_path = output_path.with_suffix(output_path.suffix + '.tmp')
        with open(temp_path, 'w', encoding='utf-8') as f:
            f.write(processed_content)
        
        os.replace(temp_path, output_path)
        
        typer.echo(f"脱敏完成: {output_path}")
        
    except Exception as e:
        if 'temp_path' in locals() and temp_path.exists():
            temp_path.unlink()
        typer.echo(f"处理失败: {str(e)}", err=True)
        raise typer.Exit(1)


def desensitize_string(text: str) -> str:
    """脱敏字符串中的敏感信息"""
    
    phone_pattern = r'(?<![a-zA-Z0-9_-])(1[3-9]\d)(\d{4})(\d{4})(?![a-zA-Z0-9_-])'
    
    def phone_replacement(match):
        return f'{match.group(1)}****{match.group(3)}'
    
    result = re.sub(phone_pattern, phone_replacement, text)
    
    email_pattern = r'(?<![a-zA-Z0-9_-])([a-zA-Z0-9._%+-]{1,3})[a-zA-Z0-9._%+-]*@([a-zA-Z0-9.-]+\.[a-zA-Z]{2,})(?![a-zA-Z0-9_-])'
    
    def email_replacement(match):
        return f'{match.group(1)}****@{match.group(2)}'
    
    result = re.sub(email_pattern, email_replacement, result)
    
    return result


def traverse_and_desensitize(obj):
    """递归遍历对象并脱敏"""
    if isinstance(obj, dict):
        return {k: traverse_and_desensitize(v) for k, v in obj.items()}
    elif isinstance(obj, list):
        return [traverse_and_desensitize(item) for item in obj]
    elif isinstance(obj, str):
        return desensitize_string(obj)
    else:
        return obj


def process_log_content(content: str) -> str:
    """处理日志内容，脱敏敏感信息"""
    try:
        data = json.loads(content)
        processed = traverse_and_desensitize(data)
        return json.dumps(processed, ensure_ascii=False, indent=2)
    except json.JSONDecodeError:
        return process_text_lines(content)


def process_text_lines(content: str) -> str:
    """按行处理非 JSON 日志内容"""
    lines = content.split('\n')
    processed_lines = []
    for line in lines:
        try:
            data = json.loads(line)
            processed = traverse_and_desensitize(data)
            processed_lines.append(json.dumps(processed, ensure_ascii=False))
        except json.JSONDecodeError:
            processed_lines.append(desensitize_string(line))
    return '\n'.join(processed_lines)


if __name__ == "__main__":
    app()
