# =============================================================================
# 风控规则服务 - Makefile
# =============================================================================
# 本地开发和CI构建脚本
# =============================================================================

.PHONY: help install install-dev lint format test test-cov run run-dev celery-worker celery-beat clean db-init db-migrate db-upgrade

# 默认目标
help:
	@echo "风控规则服务 - 可用命令:"
	@echo ""
	@echo "安装依赖:"
	@echo "  install          安装生产依赖"
	@echo "  install-dev      安装开发依赖（包括测试、lint工具）"
	@echo ""
	@echo "代码质量:"
	@echo "  lint             运行代码检查（ruff + mypy）"
	@echo "  format           自动格式化代码（ruff）"
	@echo ""
	@echo "测试:"
	@echo "  test             运行测试"
	@echo "  test-cov         运行测试并生成覆盖率报告"
	@echo ""
	@echo "运行服务:"
	@echo "  run              生产模式运行服务"
	@echo "  run-dev          开发模式运行服务（热重载）"
	@echo "  celery-worker    启动 Celery Worker"
	@echo "  celery-beat      启动 Celery Beat（定时任务）"
	@echo ""
	@echo "数据库:"
	@echo "  db-init          初始化数据库"
	@echo "  db-migrate       创建数据库迁移"
	@echo "  db-upgrade       应用数据库迁移"
	@echo ""
	@echo "其他:"
	@echo "  clean            清理临时文件"

# -----------------------------------------------------------------------------
# 安装依赖
# -----------------------------------------------------------------------------

install:
	pip install -e .

install-dev:
	pip install -e ".[dev]"

# -----------------------------------------------------------------------------
# 代码质量
# -----------------------------------------------------------------------------

lint:
	ruff check app/ tests/
	mypy app/

format:
	ruff format app/ tests/
	ruff check --fix app/ tests/

# -----------------------------------------------------------------------------
# 测试
# -----------------------------------------------------------------------------

test:
	pytest tests/ -v

test-cov:
	pytest tests/ -v --cov=app --cov-report=term-missing --cov-report=html

# -----------------------------------------------------------------------------
# 运行服务
# -----------------------------------------------------------------------------

run:
	uvicorn app.main:app --host 0.0.0.0 --port 8000

run-dev:
	uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload

celery-worker:
	celery -A app.celery_app worker --loglevel=info

celery-beat:
	celery -A app.celery_app beat --loglevel=info

# -----------------------------------------------------------------------------
# 数据库
# -----------------------------------------------------------------------------

db-init:
	python -c "from app.database import init_db; import asyncio; asyncio.run(init_db())"

db-migrate:
	@echo "请确保已安装 alembic 并配置好"
	alembic revision --autogenerate -m "$(message)"

db-upgrade:
	alembic upgrade head

# -----------------------------------------------------------------------------
# 清理
# -----------------------------------------------------------------------------

clean:
	rm -rf .pytest_cache
	rm -rf .mypy_cache
	rm -rf .ruff_cache
	rm -rf htmlcov
	rm -rf dist
	rm -rf build
	rm -rf *.egg-info
	find . -type d -name "__pycache__" -exec rm -rf {} + 2>/dev/null || true
	find . -type f -name "*.pyc" -delete 2>/dev/null || true
	rm -f .coverage
	rm -f *.db
