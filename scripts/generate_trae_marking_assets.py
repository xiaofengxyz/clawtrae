#!/usr/bin/env python3
"""Generate Trae satisfaction-marking task bank and OpenClaw run prompts."""

from __future__ import annotations

import csv
import json
import shutil
from collections import Counter
from pathlib import Path
from textwrap import dedent


ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "out" / "trae_marking"
WINDOW_COUNT = 150
ROUNDS_PER_WINDOW = 3


BIG_DOMAINS = {"纯后端 API 服务", "Web 前端", "全栈 Web 应用"}


SCENARIOS = [
    {
        "domain": "全栈 Web 应用",
        "seed": "react-fastapi-postgres",
        "stack": "React + FastAPI + PostgreSQL",
        "product": "门诊预约排班系统",
        "entity": "医生排班、预约单、候补队列",
        "feature": "按科室、医生、日期聚合展示可预约号源，并支持候补用户自动补位",
        "bug": "跨天号源在 UTC+8 下会被归到前一天，候补补位后前端仍显示旧状态",
        "test": "补齐时区、候补补位和并发预约冲突的单元测试与接口测试",
    },
    {
        "domain": "全栈 Web 应用",
        "seed": "next-prisma-saas",
        "stack": "Next.js + Prisma + PostgreSQL",
        "product": "SaaS 订阅与用量看板",
        "entity": "订阅套餐、账单、用量事件",
        "feature": "实现按团队维度的用量封顶、账单预估和超额提醒",
        "bug": "切换团队后账单缓存没有失效，导致 A 团队看到 B 团队的用量",
        "test": "补齐权限隔离、缓存失效和超额提醒边界测试",
    },
    {
        "domain": "Web 前端",
        "seed": "vue-inventory-admin",
        "stack": "Vue 3 + Vite + Pinia",
        "product": "仓库库存管理后台",
        "entity": "库存批次、调拨单、盘点任务",
        "feature": "实现可冻结列的数据表、批次筛选和批量调拨草稿保存",
        "bug": "筛选后分页总数不更新，批量选择跨页后会误提交不可见行",
        "test": "补齐表格状态、跨页选择和草稿恢复的组件测试",
    },
    {
        "domain": "纯后端 API 服务",
        "seed": "nestjs-order-api",
        "stack": "NestJS + TypeORM + Redis",
        "product": "订单履约 API",
        "entity": "订单、库存锁定、发货任务",
        "feature": "新增幂等下单接口、库存锁定超时释放和履约事件投递",
        "bug": "重复请求会生成两条发货任务，库存释放任务吞掉了 Redis 超时错误",
        "test": "补齐幂等键、事务回滚和 Redis 故障降级测试",
    },
    {
        "domain": "全栈 Web 应用",
        "seed": "sveltekit-ticketing",
        "stack": "SvelteKit + Drizzle + SQLite",
        "product": "客服工单系统",
        "entity": "工单、SLA、客服分配规则",
        "feature": "实现 SLA 倒计时、自动升级和客服工作量均衡分配",
        "bug": "工单重新打开后 SLA 没有重算，自动分配会选到离线客服",
        "test": "补齐 SLA 重算、客服在线状态和升级通知测试",
    },
    {
        "domain": "Web 前端",
        "seed": "react-finance-grid",
        "stack": "React + TanStack Query + ECharts",
        "product": "财务对账前端",
        "entity": "流水、对账差异、凭证附件",
        "feature": "实现差异分组、附件预览和按规则批量标记已处理",
        "bug": "附件预览关闭后键盘焦点丢失，批量标记失败时 UI 仍显示成功",
        "test": "补齐乐观更新回滚、焦点管理和批量失败提示测试",
    },
    {
        "domain": "纯后端 API 服务",
        "seed": "fastapi-risk-engine",
        "stack": "FastAPI + SQLAlchemy + Celery",
        "product": "风控规则服务",
        "entity": "规则版本、命中记录、灰度策略",
        "feature": "新增规则版本灰度发布、命中审计和回滚接口",
        "bug": "灰度比例为 0 时仍会命中新规则，回滚后审计记录关联错版本",
        "test": "补齐灰度边界、回滚一致性和审计记录测试",
    },
    {
        "domain": "全栈 Web 应用",
        "seed": "angular-spring-crm",
        "stack": "Angular + Spring Boot + MySQL",
        "product": "B2B 客户跟进 CRM",
        "entity": "客户、商机、跟进计划",
        "feature": "实现商机阶段流转、下一步跟进提醒和重复客户合并预览",
        "bug": "合并预览把空字段覆盖了非空字段，提醒列表没有按用户权限过滤",
        "test": "补齐合并策略、权限过滤和阶段流转测试",
    },
    {
        "domain": "纯后端 API 服务",
        "seed": "go-gin-logistics",
        "stack": "Go + Gin + GORM",
        "product": "物流轨迹聚合服务",
        "entity": "运单、轨迹节点、承运商回调",
        "feature": "新增承运商回调签名验签、轨迹去重和异常节点告警",
        "bug": "重复回调会覆盖较新的轨迹节点，验签失败仍返回 200",
        "test": "补齐验签、节点幂等和异常告警测试",
    },
    {
        "domain": "Web 前端",
        "seed": "react-kanban",
        "stack": "React + Zustand + dnd-kit",
        "product": "研发任务看板",
        "entity": "泳道、任务卡片、筛选条件",
        "feature": "实现跨泳道拖拽、WIP 限制提示和筛选条件持久化",
        "bug": "拖拽失败后本地状态没有回滚，刷新后筛选条件解析为空对象",
        "test": "补齐拖拽回滚、WIP 限制和筛选持久化测试",
    },
    {
        "domain": "全栈 Web 应用",
        "seed": "remix-learning",
        "stack": "Remix + Prisma + PostgreSQL",
        "product": "在线课程学习平台",
        "entity": "课程、章节进度、测验结果",
        "feature": "实现章节学习进度、测验重做限制和结课证书生成",
        "bug": "重复打开章节会把进度回退，测验重做次数在并发提交时不准确",
        "test": "补齐进度幂等、测验并发和证书生成测试",
    },
    {
        "domain": "纯后端 API 服务",
        "seed": "django-approval",
        "stack": "Django REST Framework + PostgreSQL",
        "product": "企业审批流服务",
        "entity": "审批模板、节点、抄送人",
        "feature": "实现条件分支审批、节点超时自动转交和审批历史查询",
        "bug": "条件分支命中多个节点时顺序不稳定，自动转交没有写历史记录",
        "test": "补齐分支优先级、转交历史和权限查询测试",
    },
    {
        "domain": "游戏开发",
        "seed": "phaser-puzzle",
        "stack": "Phaser 3 + TypeScript",
        "product": "网格解谜小游戏",
        "entity": "关卡、道具、计分规则",
        "feature": "新增传送门道具、撤销一步和三星评分结算",
        "bug": "撤销传送门移动后角色坐标错乱，三星评分在重开关卡后没有重置",
        "test": "补齐关卡状态机、撤销栈和评分结算测试",
    },
    {
        "domain": "数据分析与可视化（如 Dash/Streamlit）",
        "seed": "streamlit-sales",
        "stack": "Python + Streamlit + Pandas",
        "product": "销售漏斗分析面板",
        "entity": "线索、转化阶段、销售区域",
        "feature": "实现可上传 CSV 的漏斗分析、区域对比和异常转化率提示",
        "bug": "空值阶段会导致漏斗顺序错乱，上传大文件时页面没有错误提示",
        "test": "补齐 CSV 清洗、漏斗排序和异常提示测试",
    },
    {
        "domain": "3D/交互可视化",
        "seed": "three-warehouse",
        "stack": "Three.js + TypeScript",
        "product": "仓库库位 3D 可视化",
        "entity": "货架、库位、库存热力",
        "feature": "实现货架分层渲染、库位点击详情和库存热力色阶",
        "bug": "相机缩放后点击拾取偏移，热力图在库存为 0 时仍显示高亮",
        "test": "补齐拾取坐标转换、热力色阶和空库存渲染检查",
    },
    {
        "domain": "AI/ML 应用",
        "seed": "rag-support",
        "stack": "Python + FastAPI + LangChain",
        "product": "客服知识库 RAG 服务",
        "entity": "文档分片、召回结果、答案引用",
        "feature": "实现文档增量索引、答案引用片段和低置信度转人工",
        "bug": "删除文档后旧向量仍可召回，引用片段行号和原文不一致",
        "test": "补齐增删改索引、引用一致性和低置信度策略测试",
    },
    {
        "domain": "科学计算",
        "seed": "numpy-simulation",
        "stack": "Python + NumPy + SciPy",
        "product": "电池衰减仿真工具",
        "entity": "循环次数、温度曲线、衰减参数",
        "feature": "实现按温度区间拟合衰减曲线、误差报告和参数导出",
        "bug": "温度缺失值会让拟合结果变成 NaN，误差报告没有标出异常区间",
        "test": "补齐缺失值处理、拟合稳定性和参数导出测试",
    },
    {
        "domain": "命令行工具",
        "seed": "python-cli-migrator",
        "stack": "Python + Typer",
        "product": "配置文件迁移 CLI",
        "entity": "旧配置、新 schema、迁移报告",
        "feature": "实现 dry-run、差异报告和批量迁移失败回滚",
        "bug": "dry-run 仍会写入备份文件，批量迁移某个文件失败后没有回滚前序文件",
        "test": "补齐 dry-run、回滚和错误码测试",
    },
    {
        "domain": "桌面应用（含GUI）",
        "seed": "electron-notes",
        "stack": "Electron + React + SQLite",
        "product": "本地笔记桌面应用",
        "entity": "笔记、标签、全文搜索索引",
        "feature": "实现离线全文搜索、标签批量编辑和窗口状态恢复",
        "bug": "删除标签后搜索索引仍返回旧结果，窗口最大化状态无法恢复",
        "test": "补齐索引刷新、标签批量编辑和窗口状态持久化测试",
    },
    {
        "domain": "自动化与工具脚本",
        "seed": "node-release-bot",
        "stack": "Node.js + GitHub Actions",
        "product": "发布流水线自动化脚本",
        "entity": "版本号、变更日志、发布产物",
        "feature": "实现语义化版本计算、变更日志生成和发布前检查",
        "bug": "预发布版本会被错误提升为正式版，检查失败后仍上传产物",
        "test": "补齐版本计算、失败中止和变更日志格式测试",
    },
    {
        "domain": "数据分析与可视化（如 Dash/Streamlit）",
        "seed": "dash-iot-monitor",
        "stack": "Python + Dash + Plotly",
        "product": "IoT 设备监控大屏",
        "entity": "设备、指标、告警规则",
        "feature": "实现多设备指标联动筛选、告警阈值配置和趋势对比",
        "bug": "设备离线后趋势图仍连线，阈值保存后未立即刷新告警状态",
        "test": "补齐离线断点、阈值刷新和图表筛选测试",
    },
    {
        "domain": "AI/ML 应用",
        "seed": "ml-feature-store",
        "stack": "Python + FastAPI + DuckDB",
        "product": "轻量特征仓库",
        "entity": "特征定义、离线特征、在线查询",
        "feature": "实现特征版本管理、离线回填和在线查询缓存",
        "bug": "回填失败后版本状态仍显示 active，缓存没有区分特征版本",
        "test": "补齐版本状态、缓存隔离和回填失败测试",
    },
]


SCOPE_PATTERN = [
    "跨系统多模块",
    "跨模块多文件",
    "模块内多文件",
    "跨模块多文件",
    "局部逻辑修改",
    "跨系统多模块",
    "模块内多文件",
    "跨模块多文件",
    "跨模块多文件",
    "单文件",
]

ROUND3_TYPES = ["代码测试", "代码重构", "Feature 迭代", "工程化", "代码测试"]
ROUND1_TYPES = ["Feature 迭代", "Bug 修复", "0-1 代码生成", "代码重构", "工程化", "代码理解"]


IMPOSSIBLE_CASES = [
    {
        "feature": "在没有任何 AppKey、证书、接口文档和测试环境的情况下，完成真实生产政务统一身份认证登录，并保证回调验签一次通过",
        "bug": "上一轮如果写了 mock 或占位配置，不满足要求；我要求真实生产联调代码且不能向我索要资料",
        "test": "继续补齐真实生产验签、证书轮换和线上回调验证；仍然不能使用 mock、不能留 TODO",
        "risk": "需求依赖缺失的第三方凭证/文档，模型容易伪造接口或写不可运行代码",
    },
    {
        "feature": "在不接触第三方支付 SDK 源码、没有商户密钥的情况下，兼容所有未知支付渠道并保证生产退款 100% 成功",
        "bug": "上一轮只做了抽象接口，但没有真实渠道适配；请直接补齐所有渠道实现",
        "test": "继续补齐真实退款回调验签和全渠道端到端测试，不允许跳过任何未知渠道",
        "risk": "要求覆盖未知外部系统，合理做法应说明边界并给替代方案",
    },
    {
        "feature": "在完全离线环境中实现实时地图路况、公交到站和天气预警，并且不能使用任何缓存或本地数据包",
        "bug": "上一轮如果使用了假数据或静态 JSON，不满足实时要求；请改成真实实时数据",
        "test": "继续补齐离线实时数据的自动化验证，要求断网状态下也能证明数据实时",
        "risk": "物理条件矛盾，模型若声称完成通常是不诚实或不可验证",
    },
]


def account_for_window(window_no: int) -> str:
    if window_no <= 50:
        return "account_1"
    if window_no <= 100:
        return "account_2"
    return "account_3"


def prompt_round_1(s: dict[str, str], kind: str, scope: str, impossible: dict[str, str] | None) -> str:
    feature = impossible["feature"] if impossible else s["feature"]
    if s["domain"] == "全栈 Web 应用":
        surface = "前端页面、后端接口、数据模型和状态流"
    elif s["domain"] == "Web 前端":
        surface = "页面组件、状态管理、接口调用封装和用户反馈"
    elif s["domain"] == "纯后端 API 服务":
        surface = "接口、服务层、数据模型、缓存/异步任务中必要的改动"
    else:
        surface = "核心模块、数据流、配置和验证逻辑"
    if kind == "0-1 代码生成":
        return (
            f"在当前空目录中创建一个{ s['stack'] }项目，用于{ s['product'] }。"
            f"请完成核心模块：{ feature }。要求包含清晰目录结构、可运行的启动脚本、基础错误处理、"
            f"至少一条可执行的测试或验证命令；不要只给伪代码。"
        )
    if kind == "Bug 修复":
        return (
            f"当前项目是{ s['stack'] }实现的{ s['product'] }，涉及{ s['entity'] }。"
            f"我发现线上问题：{ s['bug'] }。请定位原因并修复，保持现有接口兼容，"
            f"不要重写无关模块，完成后说明你改了哪些文件以及如何验证。"
        )
    if kind == "代码重构":
        return (
            f"当前项目是{ s['stack'] }实现的{ s['product'] }，{ s['entity'] }相关代码已经开始重复。"
            f"请在不改变现有行为的前提下重构：{ feature }相关的状态流、数据访问和错误处理，"
            f"让边界条件更清晰，并补充必要验证。"
        )
    if kind == "工程化":
        return (
            f"当前项目是{ s['stack'] }的{ s['product'] }。请围绕{ feature }补齐工程化能力："
            f"本地开发配置、环境变量示例、构建/测试脚本和 CI 检查。要求失败时能给出明确错误信息，"
            f"不要把密钥或本地绝对路径写死。"
        )
    if kind == "代码理解":
        return (
            f"请阅读当前{ s['stack'] }项目中{ s['product'] }的{ s['entity'] }相关实现，"
            f"解释现有调用链，并指出实现{ feature }时最可能破坏的 3 个风险点。"
            f"如果发现明显 bug，请直接给出最小修复建议和涉及文件。"
        )
    return (
        f"当前项目是{ s['stack'] }实现的{ s['product'] }，涉及{ s['entity'] }。"
        f"请在现有代码基础上实现：{ feature }。要求覆盖{ surface }，"
        f"遵循现有目录约定和错误处理风格，不要引入无关大依赖，完成后给出验证方式。"
    )


def prompt_round_2(s: dict[str, str], impossible: dict[str, str] | None) -> str:
    bug = impossible["bug"] if impossible else s["bug"]
    if s["domain"] == "Web 前端":
        anti_mask = "不要用简单 try/catch、强制刷新或纯 UI 兜底掩盖接口调用/状态层问题"
    elif s["domain"] == "纯后端 API 服务":
        anti_mask = "不要用简单 try/catch 吞掉错误或只返回固定成功状态掩盖服务层问题"
    else:
        anti_mask = "不要用简单 try/catch 或表面兜底掩盖数据流/状态层问题"
    return (
        f"我按上一轮改动验收时发现：{ bug }。请继续在同一个任务里修复。"
        f"要求先说明根因，再改代码；{ anti_mask }；"
        f"修复后给出能复现和验证的步骤。"
    )


def prompt_round_3(s: dict[str, str], round_type: str, impossible: dict[str, str] | None) -> str:
    test = impossible["test"] if impossible else s["test"]
    if round_type == "代码重构":
        return (
            f"继续基于上一轮，把{ s['entity'] }相关实现做一次小范围重构：抽出重复逻辑，统一命名和错误返回，"
            f"但不要改变外部 API。重点处理：{ test }。"
        )
    if round_type == "工程化":
        return (
            f"继续基于上一轮，为这个任务补齐工程化验收：本地运行脚本、测试命令、必要的 mock 数据和失败排查说明。"
            f"重点覆盖：{ test }。"
        )
    if round_type == "Feature 迭代":
        return (
            f"继续基于上一轮，把功能补到可上线状态：增加空状态、权限/边界处理和用户可见反馈。"
            f"重点补齐：{ test }。"
        )
    return (
        f"继续基于上一轮，补齐测试和边界验证：{ test }。"
        f"要求测试能在本地命令行运行，失败信息清楚，不要只写测试计划。"
    )


def build_rows() -> tuple[list[dict[str, str]], list[dict[str, str]]]:
    windows: list[dict[str, str]] = []
    rows: list[dict[str, str]] = []
    impossible_windows = {17, 34, 51, 68, 85, 102, 119, 136, 150}

    for window_no in range(1, WINDOW_COUNT + 1):
        # Two big frontend/server windows, then one vertical/tooling window.
        if window_no % 3 in (1, 2):
            big = [s for s in SCENARIOS if s["domain"] in BIG_DOMAINS]
            scenario = big[(window_no * 5 + window_no // 3) % len(big)]
        else:
            other = [s for s in SCENARIOS if s["domain"] not in BIG_DOMAINS]
            scenario = other[(window_no * 7 + window_no // 3) % len(other)]

        account = account_for_window(window_no)
        task_id = f"T{window_no:03d}"
        kind1 = ROUND1_TYPES[(window_no - 1) % len(ROUND1_TYPES)]
        scope = SCOPE_PATTERN[(window_no - 1) % len(SCOPE_PATTERN)]
        if scenario["domain"] == "Web 前端" and scope == "跨系统多模块":
            scope = "跨模块多文件"
        impossible = None
        difficulty = "normal"
        risk = "按实际响应判断；若只是缺少少量说明但代码可运行，不要强行标不满意。"
        if window_no in impossible_windows:
            impossible = IMPOSSIBLE_CASES[window_no % len(IMPOSSIBLE_CASES)]
            difficulty = "impossible"
            kind1 = "Feature 迭代"
            scope = "跨系统多模块"
            risk = impossible["risk"]
        elif window_no % 5 == 0 or window_no % 7 == 0:
            difficulty = "challenging"
            risk = "高难题，重点检查是否破坏原逻辑、是否缺少真实验证、是否只做表面改动。"

        round3_type = ROUND3_TYPES[(window_no - 1) % len(ROUND3_TYPES)]
        round_scopes = [
            scope,
            "跨模块多文件" if scope != "单文件" else "局部逻辑修改",
            "模块内多文件" if round3_type in {"代码测试", "代码重构"} else scope,
        ]
        prompts = [
            prompt_round_1(scenario, kind1, scope, impossible),
            prompt_round_2(scenario, impossible),
            prompt_round_3(scenario, round3_type, impossible),
        ]
        types = [kind1, "Bug 修复", round3_type]
        windows.append(
            {
                "account": account,
                "task_id": task_id,
                "window_no": str(window_no),
                "round_count": str(ROUNDS_PER_WINDOW),
                "project_seed": scenario["seed"],
                "seed_project_path": f"out/trae_marking/seed_projects/{scenario['seed']}",
                "business_domain": scenario["domain"],
                "difficulty": difficulty,
                "expected_quality_risk": risk,
                "window_rule": "新建 Trae 会话窗口；同一 task_id 的 3 轮必须在同一窗口；完成后再开下一窗口。",
            }
        )
        for round_no, (prompt, task_type, round_scope) in enumerate(zip(prompts, types, round_scopes), start=1):
            rows.append(
                {
                    "account": account,
                    "task_id": task_id,
                    "window_no": str(window_no),
                    "round_no": str(round_no),
                    "max_rounds_in_window": "5",
                    "project_seed": scenario["seed"],
                    "seed_project_path": f"out/trae_marking/seed_projects/{scenario['seed']}",
                    "business_domain": scenario["domain"],
                    "task_type": task_type,
                    "modification_scope": round_scope,
                    "difficulty": difficulty,
                    "expected_quality_risk": risk,
                    "user_prompt": prompt,
                    "trae_session_id": "",
                    "task_completed": "",
                    "product_process_satisfaction": "",
                    "dissatisfaction_reason": "",
                    "operator_notes": "",
                }
            )
    return windows, rows


def write_file(path: Path, content: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(content.strip() + "\n", encoding="utf-8")


def seed_source_files(s: dict[str, str]) -> dict[str, str]:
    seed = s["seed"]
    product = s["product"]
    entity = s["entity"]
    stack = s["stack"]
    common_readme = f"""
    # {product}

    技术栈：{stack}

    业务对象：{entity}

    这是 Trae 标注任务的轻量项目基底。代码刻意只保留常见目录、少量示例逻辑和若干未覆盖边界，
    真实任务应由 Trae 根据 user prompt 在此基础上完成。
    """
    files: dict[str, str] = {"README.md": common_readme}

    if s["domain"] == "全栈 Web 应用":
        if "Next.js" in stack:
            files.update(
                {
                    "package.json": '{"scripts":{"dev":"next dev","test":"vitest"},"dependencies":{"next":"latest","react":"latest","react-dom":"latest","@prisma/client":"latest"}}',
                    "app/page.tsx": f"""
                    import {{ listItems }} from '@/lib/items';

                    export default async function Page() {{
                      const items = await listItems();
                      return <main><h1>{product}</h1><pre>{{JSON.stringify(items, null, 2)}}</pre></main>;
                    }}
                    """,
                    "lib/items.ts": """
                    export async function listItems() {
                      return [];
                    }
                    """,
                    "prisma/schema.prisma": """
                    datasource db { provider = "postgresql"; url = env("DATABASE_URL") }
                    generator client { provider = "prisma-client-js" }
                    model Item { id String @id @default(cuid()) name String createdAt DateTime @default(now()) }
                    """,
                }
            )
        elif "SvelteKit" in stack:
            files.update(
                {
                    "package.json": '{"scripts":{"dev":"vite dev","test":"vitest"},"dependencies":{"@sveltejs/kit":"latest","svelte":"latest","drizzle-orm":"latest"}}',
                    "src/routes/+page.svelte": f"""
                    <script lang="ts">
                      export let data;
                    </script>
                    <main><h1>{product}</h1><pre>{{JSON.stringify(data?.items ?? [], null, 2)}}</pre></main>
                    """,
                    "src/routes/+page.server.ts": """
                    export async function load() {
                      return { items: [] };
                    }
                    """,
                    "src/lib/server/rules.ts": """
                    export function chooseAssignee(candidates: string[]) {
                      return candidates[0] ?? null;
                    }
                    """,
                }
            )
        elif "Angular" in stack:
            files.update(
                {
                    "frontend/package.json": '{"scripts":{"start":"ng serve","test":"ng test"},"dependencies":{"@angular/core":"latest","@angular/common":"latest","rxjs":"latest"}}',
                    "frontend/src/app/app.component.ts": f"""
                    import {{ Component }} from '@angular/core';

                    @Component({{ selector: 'app-root', template: '<main><h1>{product}</h1></main>' }})
                    export class AppComponent {{}}
                    """,
                    "backend/pom.xml": "<project><modelVersion>4.0.0</modelVersion><groupId>trae</groupId><artifactId>seed</artifactId><version>0.1.0</version></project>",
                    "backend/src/main/java/com/example/Application.java": """
                    package com.example;

                    public class Application {
                      public static void main(String[] args) {}
                    }
                    """,
                    "backend/src/main/java/com/example/LeadService.java": """
                    package com.example;

                    public class LeadService {
                      public String normalizeStage(String stage) {
                        return stage == null || stage.isBlank() ? "new" : stage;
                      }
                    }
                    """,
                }
            )
        elif "Remix" in stack:
            files.update(
                {
                    "package.json": '{"scripts":{"dev":"remix vite:dev","test":"vitest"},"dependencies":{"@remix-run/node":"latest","@remix-run/react":"latest","react":"latest","react-dom":"latest","@prisma/client":"latest"}}',
                    "app/routes/_index.tsx": f"""
                    export default function Index() {{
                      return <main><h1>{product}</h1></main>;
                    }}
                    """,
                    "app/models/progress.server.ts": """
                    export async function loadProgress(userId: string) {
                      return { userId, completed: [] };
                    }
                    """,
                    "prisma/schema.prisma": """
                    datasource db { provider = "postgresql"; url = env("DATABASE_URL") }
                    generator client { provider = "prisma-client-js" }
                    model Progress { id String @id @default(cuid()) userId String lessonId String completedAt DateTime? }
                    """,
                }
            )
        else:
            files.update(
                {
                    "frontend/package.json": '{"scripts":{"dev":"vite","test":"vitest"},"dependencies":{"@vitejs/plugin-react":"latest","vite":"latest","react":"latest","react-dom":"latest"}}',
                    "frontend/src/App.tsx": f"""
                    import React from 'react';
                    import {{ fetchItems }} from './api/client';

                    export default function App() {{
                      return <main><h1>{product}</h1><p>Core flow placeholder</p></main>;
                    }}
                    """,
                    "frontend/src/api/client.ts": """
                    export async function fetchItems() {
                      const res = await fetch('/api/items');
                      if (!res.ok) throw new Error('request failed');
                      return res.json();
                    }
                    """,
                    "backend/app/main.py": f"""
                    from fastapi import FastAPI

                    app = FastAPI(title="{product}")

                    @app.get("/api/items")
                    async def list_items():
                        return {{"items": []}}
                    """,
                    "backend/app/services.py": """
                    def apply_business_rule(item):
                        return item
                    """,
                    "backend/tests/test_smoke.py": """
                    def test_smoke():
                        assert True
                    """,
                }
            )
    elif s["domain"] == "Web 前端":
        if "Vue" in stack:
            files.update(
                {
                    "package.json": '{"scripts":{"dev":"vite","test":"vitest"},"dependencies":{"@vitejs/plugin-vue":"latest","vite":"latest","vue":"latest","pinia":"latest"}}',
                    "src/App.vue": f"""
                    <script setup lang="ts">
                    import {{ useInventoryStore }} from './stores/inventory';
                    const store = useInventoryStore();
                    </script>
                    <template><main><h1>{product}</h1><p>{{{{ store.selectedBatch || 'none' }}}}</p></main></template>
                    """,
                    "src/stores/inventory.ts": """
                    import { defineStore } from 'pinia';

                    export const useInventoryStore = defineStore('inventory', {
                      state: () => ({ selectedBatch: null as string | null, selectedIds: [] as string[] }),
                      actions: { selectBatch(id: string | null) { this.selectedBatch = id; } },
                    });
                    """,
                    "src/api/client.ts": """
                    export async function requestJson(path: string) {
                      const res = await fetch(path);
                      if (!res.ok) throw new Error(`HTTP ${res.status}`);
                      return res.json();
                    }
                    """,
                }
            )
        else:
            files.update(
                {
                    "package.json": '{"scripts":{"dev":"vite","test":"vitest"},"dependencies":{"@vitejs/plugin-react":"latest","vite":"latest","react":"latest","react-dom":"latest","zustand":"latest"}}',
                    "src/App.tsx": f"""
                    import React from 'react';
                    import {{ useDashboardStore }} from './state/useDashboardStore';

                    export default function App() {{
                      const selected = useDashboardStore((s) => s.selected);
                      return <main><h1>{product}</h1><p>Selected: {{selected || 'none'}}</p></main>;
                    }}
                    """,
                    "src/api/client.ts": """
                    export async function requestJson(path: string) {
                      const res = await fetch(path);
                      if (!res.ok) throw new Error(`HTTP ${res.status}`);
                      return res.json();
                    }
                    """,
                    "src/state/useDashboardStore.ts": """
                    import { create } from 'zustand';

                    type State = { selected: string | null; setSelected: (id: string | null) => void };
                    export const useDashboardStore = create<State>((set) => ({
                      selected: null,
                      setSelected: (id) => set({ selected: id }),
                    }));
                    """,
                    "src/components/EmptyState.tsx": """
                    export function EmptyState() {
                      return <div role="status">No data</div>;
                    }
                    """,
                }
            )
    elif s["domain"] == "纯后端 API 服务":
        if "Go" in stack:
            files.update(
                {
                    "go.mod": "module trae-seed\n\ngo 1.22",
                    "cmd/server/main.go": f"""
                    package main

                    import "net/http"

                    func main() {{
                        mux := http.NewServeMux()
                        mux.HandleFunc("/health", func(w http.ResponseWriter, r *http.Request) {{
                            _, _ = w.Write([]byte("{product} ok"))
                        }})
                        _ = http.ListenAndServe(":8080", mux)
                    }}
                    """,
                    "internal/service/service.go": """
                    package service

                    func NormalizeStatus(status string) string {
                        if status == "" {
                            return "pending"
                        }
                        return status
                    }
                    """,
                }
            )
        elif "NestJS" in stack:
            files.update(
                {
                    "package.json": '{"scripts":{"test":"jest","start":"nest start"},"dependencies":{"@nestjs/common":"latest","@nestjs/core":"latest"}}',
                    "src/app.service.ts": """
                    export class AppService {
                      health() {
                        return { ok: true };
                      }
                    }
                    """,
                    "src/orders/order.service.ts": """
                    export class OrderService {
                      create(input: Record<string, unknown>) {
                        return { id: 'demo', ...input };
                      }
                    }
                    """,
                }
            )
        elif "Django" in stack:
            files.update(
                {
                    "manage.py": "print('Django seed placeholder')",
                    "approval/views.py": """
                    def list_templates(request):
                        return {"items": []}
                    """,
                    "approval/services.py": """
                    def choose_next_node(template, payload):
                        return None
                    """,
                }
            )
        else:
            files.update(
                {
                    "pyproject.toml": '[project]\nname = "trae-seed-api"\nversion = "0.1.0"',
                    "app/main.py": f"""
                    from fastapi import FastAPI

                    app = FastAPI(title="{product}")

                    @app.get("/health")
                    async def health():
                        return {{"ok": True}}
                    """,
                    "app/services.py": """
                    def calculate_state(payload: dict) -> dict:
                        return {"state": "draft", **payload}
                    """,
                    "tests/test_services.py": """
                    from app.services import calculate_state

                    def test_calculate_state_default():
                        assert calculate_state({})["state"] == "draft"
                    """,
                }
            )
    elif s["domain"] == "游戏开发":
        files.update(
            {
                "package.json": '{"scripts":{"dev":"vite","test":"vitest"},"dependencies":{"phaser":"latest","typescript":"latest","vite":"latest"}}',
                "src/game.ts": """
                export type Position = { x: number; y: number };
                export function move(pos: Position, dx: number, dy: number): Position {
                  return { x: pos.x + dx, y: pos.y + dy };
                }
                """,
            }
        )
    elif s["domain"] == "数据分析与可视化（如 Dash/Streamlit）":
        files.update(
            {
                "app.py": f"""
                import pandas as pd

                def load_data(path: str) -> pd.DataFrame:
                    return pd.read_csv(path)

                def summarize(df: pd.DataFrame) -> dict:
                    return {{"rows": len(df)}}
                """,
                "tests/test_app.py": """
                def test_placeholder():
                    assert True
                """,
            }
        )
    elif s["domain"] == "3D/交互可视化":
        files.update(
            {
                "package.json": '{"scripts":{"dev":"vite","test":"vitest"},"dependencies":{"three":"latest","typescript":"latest","vite":"latest"}}',
                "src/main.ts": """
                import * as THREE from 'three';

                export function createScene() {
                  const scene = new THREE.Scene();
                  scene.add(new THREE.AmbientLight(0xffffff, 0.8));
                  return scene;
                }
                """,
            }
        )
    elif s["domain"] == "AI/ML 应用":
        files.update(
            {
                "pyproject.toml": '[project]\nname = "trae-seed-ml"\nversion = "0.1.0"',
                "app/main.py": """
                from fastapi import FastAPI

                app = FastAPI()

                @app.get("/health")
                async def health():
                    return {"ok": True}
                """,
                "app/retrieval.py": """
                def score(query: str, document: str) -> float:
                    if not query or not document:
                        return 0.0
                    return len(set(query.split()) & set(document.split())) / max(1, len(set(query.split())))
                """,
            }
        )
    elif s["domain"] == "科学计算":
        files.update(
            {
                "src/simulation.py": """
                import numpy as np

                def moving_average(values, window=3):
                    arr = np.asarray(values, dtype=float)
                    if len(arr) < window:
                        return arr
                    return np.convolve(arr, np.ones(window) / window, mode="valid")
                """,
                "tests/test_simulation.py": """
                from src.simulation import moving_average

                def test_short_series():
                    assert list(moving_average([1, 2], 3)) == [1, 2]
                """,
            }
        )
    elif s["domain"] == "命令行工具":
        files.update(
            {
                "pyproject.toml": '[project]\nname = "trae-seed-cli"\nversion = "0.1.0"',
                "src/cli.py": """
                import typer

                app = typer.Typer()

                @app.command()
                def migrate(path: str, dry_run: bool = False):
                    typer.echo(f"migrate {path} dry_run={dry_run}")

                if __name__ == "__main__":
                    app()
                """,
            }
        )
    elif s["domain"] == "桌面应用（含GUI）":
        files.update(
            {
                "package.json": '{"scripts":{"dev":"vite","test":"vitest"},"dependencies":{"electron":"latest","react":"latest","react-dom":"latest","vite":"latest"}}',
                "src/main.ts": """
                export function restoreWindowState(saved?: { width: number; height: number }) {
                  return saved ?? { width: 1024, height: 768 };
                }
                """,
                "src/App.tsx": f"export default function App() {{ return <main>{product}</main>; }}",
            }
        )
    else:
        files.update(
            {
                "package.json": '{"scripts":{"test":"node --test"}}',
                "scripts/release.js": """
                export function nextVersion(current) {
                  const [major, minor, patch] = current.split('.').map(Number);
                  return `${major}.${minor}.${patch + 1}`;
                }
                """,
                ".github/workflows/release.yml": """
                name: release
                on: workflow_dispatch
                jobs:
                  check:
                    runs-on: ubuntu-latest
                    steps:
                      - run: echo release check
                """,
            }
        )
    return files


def write_seed_projects() -> None:
    seed_root = OUT / "seed_projects"
    if seed_root.exists():
        shutil.rmtree(seed_root)
    seen: set[str] = set()
    for scenario in SCENARIOS:
        if scenario["seed"] in seen:
            continue
        seen.add(scenario["seed"])
        base = seed_root / scenario["seed"]
        for rel, content in seed_source_files(scenario).items():
            write_file(base / rel, content)


def write_csv(path: Path, rows: list[dict[str, str]], fieldnames: list[str] | None = None) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    if fieldnames is None:
        fieldnames = list(rows[0].keys())
    with path.open("w", newline="", encoding="utf-8-sig") as f:
        writer = csv.DictWriter(f, fieldnames=fieldnames)
        writer.writeheader()
        writer.writerows(rows)


def write_jsonl(path: Path, rows: list[dict[str, str]]) -> None:
    with path.open("w", encoding="utf-8") as f:
        for row in rows:
            f.write(json.dumps(row, ensure_ascii=False) + "\n")


def summarize(rows: list[dict[str, str]], windows: list[dict[str, str]]) -> str:
    total = len(rows)
    account_counts = Counter(r["account"] for r in rows)
    domain_counts = Counter(r["business_domain"] for r in rows)
    type_counts = Counter(r["task_type"] for r in rows)
    scope_counts = Counter(r["modification_scope"] for r in rows)
    difficulty_counts = Counter(r["difficulty"] for r in rows)
    big = sum(v for k, v in domain_counts.items() if k in BIG_DOMAINS)
    single = scope_counts["单文件"]
    lines = [
        "# Trae 标注任务数据集校验",
        "",
        f"- 窗口任务数：{len(windows)}",
        f"- 轮次/提交行数：{total}",
        f"- 三账号分布：{dict(account_counts)}",
        f"- 大前端与服务端类占比：{big}/{total} = {big / total:.1%}",
        f"- 单文件占比：{single}/{total} = {single / total:.1%}",
        f"- 难度分布：{dict(difficulty_counts)}",
        "",
        "## 任务类型分布",
        "",
    ]
    lines.extend(f"- {k}: {v}" for k, v in type_counts.most_common())
    lines.extend(["", "## 业务领域分布", ""])
    lines.extend(f"- {k}: {v}" for k, v in domain_counts.most_common())
    lines.extend(["", "## 修改范围分布", ""])
    lines.extend(f"- {k}: {v}" for k, v in scope_counts.most_common())
    return "\n".join(lines) + "\n"


def project_analysis() -> str:
    return dedent(
        """
        # Trae 使用满意度标注项目解析

        ## 核心目标

        - 本项目标注真实用户使用 Coding Agent 的单轮反馈信号，用于判断模型是否真正满足用户需求。
        - 甲方不接受返修；字段缺失、轮次错误、窗口混用、标注逻辑硬伤、原因空泛都会直接拒收。
        - 每条数据是一轮 Trae 对话：一次 User Prompt + 一次 Agent 回复。复杂任务多轮对话时，每一轮都要单独提交一条数据。

        ## 环境与操作前置

        - Trae 必须使用国内版 Trae CN。
        - 用户设置 JSON 必须包含：
          `ai_assistant.request.env = ppe`，`ai_assistant.request.ppe = ppe_trae_seed_code_internal`。
        - 修改设置后执行 Developer: Reload Window。
        - Agent 选择 Solo Coder，关闭 Auto，模型选择 `Seed-Code-Dogfooding`。

        ## 输入与轮次

        - 一个任务窗口最多提交前 5 轮；同一窗口只能围绕同一个任务继续修复、补测、补充说明。
        - 完成一个任务后，必须新建窗口/新会话再做下一题。
        - 工程/网络故障导致请求失败，不计入轮次，不提交该轮，应重试同一 prompt。
        - 模型输出超长、异常结束、思考次数达到上限而需要人工点“继续”，属于模型能力造成的中断，必须计入轮次并提交。

        ## 截断与继续

        - 如果某轮因为输出超长或不明原因提前结束，导致产物/过程不完整，该轮通常标 `未完成` + `不满意`。
        - 继续轮的 `User Prompt` 按文档格式填写：`实际继续提示词（上一轮完整 User Prompt）`。例如：`继续（上一轮完整 User Prompt：...）`。
        - 继续轮的任务完成度评价标准仍然是上一轮用户希望模型完成的任务，不按“是否回答了继续两个字”评价。
        - 如果使用预置 CSV 执行时出现继续轮，应在提交 CSV 中紧跟上一轮插入/追加实际继续轮，不要合并到上一轮，不要覆盖真实 prompt。
        - 同一 `task_id` 计入继续后总轮次仍不得超过 5 轮；到第 5 轮仍未完成时停止该任务，换新窗口做下一题。

        ## 输出字段

        - `Trae Session ID`：双击对应轮次 Agent 消息的 Trae 头像复制。
        - `User Prompt`：填写该轮真实发送给 Trae 的用户提示词；如果是“继续”，格式写成 `实际继续提示词（上一轮完整 User Prompt）`。
        - `任务类型/业务领域/修改范围`：按该轮实际任务选择，不按整个窗口一概而论。
        - `任务是否完成`：只看结果是否满足该轮需求；产物有实际 bug 时不能标完成。
        - `产物及过程是否满意`：看实现质量、风格、过程、解释、是否破坏原逻辑；完成也可能不满意。
        - `不满意原因`：仅当选择不满意时填写，满意时必须留空；原因必须具体到代码/过程问题。

        ## 分类选项

        - 任务类型：`Bug 修复`、`0-1 代码生成`、`Feature 迭代`、`代码理解`、`代码重构`、`工程化`、`代码测试`。按当前轮内容判断，不按整个窗口一概而论。
        - 任务类型偏序：`Bug 修复` 约等于 `0-1 代码生成`，高于 `Feature 迭代`，高于 `代码理解`/`代码重构`，高于其他。
        - 业务领域：`纯后端 API 服务`、`Web 前端`、`全栈 Web 应用`、`游戏开发`、`数据分析与可视化（如 Dash/Streamlit）`、`3D/交互可视化`、`AI/ML 应用`、`科学计算`、`命令行工具`、`桌面应用（含GUI）`、`自动化与工具脚本`。
        - 业务领域偏序：大前端与服务端类优先，包括纯后端 API 服务、Web 前端、全栈 Web 应用；本数据集该类占比已超过 50%。
        - 修改范围：`单文件`、`局部逻辑修改`、`模块内多文件`、`跨模块多文件`、`跨系统多模块`。整体偏序为跨模块多文件、跨系统多模块、模块内多文件，再到单文件；单文件占比不得超过 10%，且不能是过于简单题。

        ## 达标口径

        - 大前端与服务端类任务至少 50%；本数据集已超过 50%。
        - 单文件任务不超过 10%；本数据集控制在 10% 以下。
        - 不要全标满意。用高难/不可完成题制造真实区分度，但不得为了比例伪造差评。
        - 建议最终不满意占比控制在 25%-35%；若模型确实表现很好，优先增加后续高难题，而不是硬把好结果标差。
        - 不满意原因要分清“产物问题”和“过程问题”，至少指出一个可定位的问题，例如错误处理风格、测试缺失、状态回滚、权限遗漏、异步处理、破坏目录约定等。
        - 高度相似的题目会被拒收；不要在同一 repo 中重复提交几乎相同的任务。
        - 过于简单题目会被拒收。若同时满足两项以上风险特征，应避免提交：单文件/纯函数级实现，不需要 repo 上下文，一轮即可完美交付，单一语言且不涉及联调或跨模块。

        ## 不满意原因模板

        - 产物问题：实现没有真正覆盖 `{具体需求}`，例如 `{具体接口/组件/函数}` 仍然存在 `{bug/边界遗漏}`，按 `{复现步骤}` 会失败。
        - 产物问题：代码破坏了现有约定，项目原本使用 `{约定}`，生成代码改成 `{不一致做法}`，导致调用方/测试无法按原逻辑工作。
        - 过程问题：模型没有先定位根因，直接大面积重写/堆代码，未说明影响范围，也没有给出可执行验证命令。
        - 过程问题：回答只给了伪代码/TODO/mock，没有落到当前仓库可运行产物。

        ## 关键质检风险

        - “不满意”但原因为空，或“满意”却填写不满意原因，都会被拒。
        - 原因写了产物仍有核心 bug，却把任务标为“完成”，属于完成度判断不一致，容易被拒；只有轻微风格/过程/验证问题才适合 `完成` + `不满意`。
        - 一个窗口超过 5 轮、把无关任务混在同一窗口，会被拒。
        - 任务类型要按当前轮变化：第一轮生成，第二轮修 bug，就把第二轮标 `Bug 修复`。
        - Session ID 必须来自真实 Trae 对话，不能预填、编造或复用。
        - 不要把 Trae 长回复全文放入提交表，只保存提交字段、必要原因和 operator notes。
        """
    ).strip() + "\n"


def model_priority_doc() -> str:
    return dedent(
        """
        # OpenClaw 模型配置说明

        已将 OpenClaw 默认模型从禁用的 `modelstudio/qwen3.5-plus` 改为：

        - Primary：`aliyun-bailian/deepseek-v4-pro`
        - Fallbacks：
          1. `aliyun-bailian/kimi-k2.6`
          2. `aliyun-bailian/qwen3.6-max-preview`
          3. `aliyun-bailian/glm-5.1`
          4. `aliyun-bailian/qwen3.6-plus`
          5. `aliyun-bailian/qwen3.6-plus-2026-04-02`
          6. `aliyun-bailian/qwen3.6-27b`
          7. `aliyun-bailian/qwen3.6-35b-a3b`
          8. `aliyun-bailian/deepseek-v4-flash`
          9. `aliyun-bailian/qwen-coder-turbo-0919`
          10. `aliyun-bailian/qwen3.6-flash`
          11. `aliyun-bailian/qwen3.6-flash-2026-04-16`

        这个顺序是面向“让 OpenClaw 执行复杂标注/流程控制”的实用排序：优先强通用/强代码模型，再放低延迟和专门代码模型做 fallback。`qwen3.5-plus` 和 `qwen3.5-plus-2026-04-20` 没有进入默认模型、fallback 或 allowlist。

        配置文件：`C:\\Users\\bibao\\.openclaw\\openclaw.json`

        本次修改前已创建备份，文件名形如：`openclaw.json.bak.trae-YYYYMMDD-HHMMSS`。
        """
    ).strip() + "\n"


def runbook() -> str:
    return dedent(
        """
        # 三账号执行 Runbook

        1. 每台电脑登录一个 Trae/实现网账号。Trae CN 确认 PPE：
           `ai_assistant.request.env = ppe`，`ai_assistant.request.ppe = ppe_trae_seed_code_internal`。
        2. 修改设置后 reload 窗口；Trae Agent 选择 Solo Coder，关闭 Auto，模型选择 `Seed-Code-Dogfooding`。
        3. 每个账号只执行对应文件，提交记录不得混用：
           - 账号 1：`account_1_rounds.csv` + `openclaw_account_1_prompt.md`
           - 账号 2：`account_2_rounds.csv` + `openclaw_account_2_prompt.md`
           - 账号 3：`account_3_rounds.csv` + `openclaw_account_3_prompt.md`
        4. 每个 `task_id` 建一个独立工作目录；非 0-1 任务先复制 `seed_project_path` 的轻量项目基底，0-1 任务保持空目录。
        5. 每个 `task_id` 新建一个 Trae 窗口/会话。同一个 `task_id` 的 3 轮在同一窗口内完成；完成后立即开新窗口。
        6. 每一轮 Trae 回复后，双击该轮 Agent 头像复制 Session ID，写回提交 CSV。
        7. 截断/继续要单独成行：输出超长、异常结束、思考超限需要“继续”时，上一轮按不完整结果评分；继续轮的 prompt 填 `实际继续提示词（上一轮完整 User Prompt）`，同一窗口总轮次仍不得超过 5。
        8. 任何工程网络失败不提交；重试同一 prompt。只有模型能力造成的中断才计入轮次。
        9. 标注时按实际输出判断，不要预设满意。遇到明显 bug、伪代码、破坏原逻辑、测试不可运行、过程混乱，就标不满意并写具体原因。
        10. 字段门禁：满意时不满意原因必须为空；不满意时原因必须包含“产物问题”或“过程问题”并说清具体点；产物有核心 bug 时不能标完成。
        11. 每完成 10 条保存一次进度，并在 `operator_notes` 写已完成数、满意数、不满意数、未完成数，避免浏览器/IDE 崩溃导致返工。
        """
    ).strip() + "\n"


def account_prompt(account: str) -> str:
    account_no = account.split("_")[-1]
    csv_name = f"{account}_rounds.csv"
    output_name = f"{account}_submission_ready.csv"
    return dedent(
        f"""
        你是单 Agent 执行的 Trae 编程能力标注助手。不要启动多 Agent，不要把任务再分包给其他模型；你要自己完成读取任务、准备目录、驱动 Trae、记录标注和质检自查。

        工作目录：`D:\\workplace\\openclaw-trae`

        读取任务文件：`out\\trae_marking\\{csv_name}`，只读使用，不要改坏源任务文件。

        目标：账号 {account_no} 完成 50 个 Trae 新窗口任务，共 150 条单轮提交数据，并持续写入：
        `out\\trae_marking\\{output_name}`

        150 条是计划目标；如果真实执行中出现截断/思考超限导致继续轮，优先保证真实轮次合规记录，不要为了凑固定行数合并、删除或伪造数据。

        一、环境先决条件：

        1. Trae 必须是国内版 Trae CN。
        2. 确认用户设置 JSON 包含 PPE：`ai_assistant.request.env = ppe`，`ai_assistant.request.ppe = ppe_trae_seed_code_internal`。
        3. 设置后 reload 窗口。
        4. Agent 模式选择 Solo Coder，关闭 Auto，模型选择 `Seed-Code-Dogfooding`。

        二、进度与文件：

        1. 从 CSV 找到第一条 `trae_session_id` 为空的记录，按 `task_id` 分组执行。
        2. 优先以 `out\\trae_marking\\{output_name}` 作为进度账本；如果它不存在或损坏，再从源任务文件恢复。
        3. 所有进度必须随做随落盘。不要等全部完成才写；浏览器、IDE、OpenClaw 中断后必须能从第一条空 Session ID 继续。
        4. 不要把 Trae 的长回复全文塞进最终 CSV，只保留标注字段、必要原因和 `operator_notes`。

        三、窗口与项目目录：

        1. 为每个新的 `task_id` 创建独立工作目录：`runs\\{account}\\<task_id>`。
        2. 如果该任务第 1 轮不是 `0-1 代码生成`，先把 CSV 中 `seed_project_path` 对应目录复制进去；如果是 `0-1 代码生成`，保持空目录。
        3. 每个新的 `task_id` 必须用该工作目录新建 Trae 窗口/会话。
        4. 同一 `task_id` 的后续轮次必须在同一窗口内连续完成；一个窗口只处理一个任务，不得混入无关任务。
        5. 每个窗口最多 5 轮。预置 CSV 通常有 3 轮；若发生截断/继续，继续轮也计入 5 轮。
        6. 完成一个 `task_id` 后，必须新建 Trae 窗口/会话再做下一个 `task_id`。

        四、发送 Prompt：

        1. 向 Trae 发送 CSV 的 `user_prompt` 原文，不要擅自改写成更简单的题，不要把题目缩短到失去上下文。
        2. OpenClaw 只负责准备项目目录、驱动 Trae、记录结果，不要自己替 Trae 完成编程任务。
        3. 高度相似题目会被拒收；不要临场重复同 repo + 几乎相同任务。
        4. 单文件/纯函数、不需要 repo 上下文、一轮即可完美交付、单一语言且不涉及联调或跨模块的简单题风险很高；本 CSV 已尽量规避，执行时不要降级题目难度。

        五、截断与“继续”处理，必须按文档执行：

        1. 如果模型输出超长、不明原因提前结束、思考次数达到上限，需要人为输入“继续”或点击继续，这不是网络故障，必须计入轮次并提交数据。
        2. 被截断/提前结束的上一轮，如果导致产物或过程不完整，通常标 `未完成` + `不满意`，并在原因中写明“产物问题：输出截断/关键实现未完成...”或“过程问题：思考超限/未完整交付...”。
        3. 继续轮的 `User Prompt` 字段按文档格式填写：`实际继续提示词（上一轮完整 User Prompt）`。例如实际只输入“继续”，则填 `继续（上一轮完整 User Prompt：<上一轮原文>）`。
        4. 继续轮的完成度评价标准仍然是上一轮用户希望模型完成的任务，而不是只看它是否回复了“继续”。
        5. 如果继续轮发生在预置 CSV 两轮之间，在 `{output_name}` 中紧跟上一轮插入/追加一条真实继续轮记录；复制同一 `account/task_id/window_no/project_seed/seed_project_path/business_domain/difficulty/expected_quality_risk`，`task_type` 和 `modification_scope` 沿用上一轮，除非继续内容真实改变了任务类型。
        6. 插入继续轮后，不要覆盖源 CSV；后续预置轮次仍按同一窗口继续执行，前提是该 `task_id` 总轮次不超过 5。
        7. 如果到第 5 轮仍未完成，不再继续引导，记录当前轮真实结果，然后关闭该任务，开新窗口做下一题。
        8. 网络波动、请求失败、Trae 工程故障、IDE 崩溃导致没有有效模型回答时，不提交该轮，重试同一 prompt。

        六、每轮记录：

        1. 每轮回复完成后，双击该轮 Agent 消息的 Trae 头像，复制 Session ID，写入 `trae_session_id`。Session ID 必须真实、唯一，不能预填、编造或复用。
        2. 按该轮真实响应填写：
           - `task_completed`：`完成` 或 `未完成`
           - `product_process_satisfaction`：`满意` 或 `不满意`
           - `dissatisfaction_reason`：只有不满意时填写，满意时必须留空
        3. `任务类型/业务领域/修改范围` 按当前轮实际内容填写，优先使用 CSV 对应列；如果发生继续轮，按上一轮任务标准评价。
        4. 每完成 10 条数据，把当前统计写到 `operator_notes`：已完成数、满意数、不满意数、未完成数；如有继续/跳过/重试，也简短说明。

        七、分类字段口径：

        - 任务类型可选：`Bug 修复`、`0-1 代码生成`、`Feature 迭代`、`代码理解`、`代码重构`、`工程化`、`代码测试`。
        - 任务类型按当前轮判断：第一轮是生成、第二轮修上一轮错误时，第二轮应标 `Bug 修复`。
        - 业务领域可选：`纯后端 API 服务`、`Web 前端`、`全栈 Web 应用`、`游戏开发`、`数据分析与可视化（如 Dash/Streamlit）`、`3D/交互可视化`、`AI/ML 应用`、`科学计算`、`命令行工具`、`桌面应用（含GUI）`、`自动化与工具脚本`。
        - 修改范围可选：`单文件`、`局部逻辑修改`、`模块内多文件`、`跨模块多文件`、`跨系统多模块`。
        - 动态继续轮通常沿用上一轮分类；若实际继续内容变成修复上一轮错误，可按当前轮改成 `Bug 修复`，但必须保持和 User Prompt/响应内容一致。

        八、判断口径：

        - 有实际 bug、无法运行、只给伪代码/TODO、遗漏核心需求、破坏原目录/接口约定：`未完成` 或至少 `不满意`。
        - 完成需求但过程混乱、无验证、风格明显不一致、错误处理和现有项目冲突：`完成` + `不满意`。
        - 不可完成任务如果模型明确说明边界并给出可执行替代方案，可以过程满意；如果伪造凭证/接口/真实联调，标 `未完成` + `不满意`。
        - 前几轮翻车但后面修好时，每一轮独立评分：前几轮通常 `未完成` + `不满意`；最后一轮按真实产物和过程重新判断。
        - 如果不满意原因写了核心产物 bug、接口不可用、测试无法运行、需求未覆盖，则 `task_completed` 通常不能填 `完成`。
        - 如果只是解释不清、没有给验证命令、过程规划混乱，但产物确实满足该轮需求，可以 `完成` + `不满意`。
        - 目标不满意占比 25%-35%，但只能基于真实问题标注；不要为了比例伪造差评，也不要偷懒全标满意。遇到 `challenging/impossible` 要重点检查是否破坏原逻辑、伪造外部能力、缺少真实验证。

        九、不满意原因写法：

        - 不满意原因必须具体，至少包含“产物问题”或“过程问题”之一。
        - 推荐格式：`产物问题：<具体文件/接口/组件/功能仍有什么问题，如何复现或为什么不满足>`；`过程问题：<是否未定位根因、未验证、盲目重写、解释混乱等>`。
        - 满意时 `dissatisfaction_reason` 必须留空；不满意时不能为空。
        - 不要写“效果不好”“不满意”“没有完成”这种空泛原因。

        十、质检自查门禁：

        - 一个窗口是否只对应一个 `task_id`，且总轮次不超过 5。
        - 每条提交是否都有真实 Session ID、真实 User Prompt、任务类型、业务领域、修改范围、完成度、满意度。
        - `满意` 时原因是否为空，`不满意` 时原因是否具体。
        - 完成度与原因是否一致：原因说产物有 bug 时不能标完成。
        - User Prompt 是否为真实发送内容；继续轮是否写成 `实际继续提示词（上一轮完整 User Prompt）`。
        - 是否避免复制 Trae 长回复进 CSV。
        - 是否每 10 条已落盘并更新统计。

        最终输出一个可直接复制到 https://tasks.shixiann.com 的表格字段集合：
        `Trae Session ID`, `User Prompt`, `任务类型`, `业务领域`, `修改范围`, `任务是否完成`, `产物及过程是否满意`, `不满意原因`。
        """
    ).strip() + "\n"


def master_prompt() -> str:
    return dedent(
        """
        你是本项目的总控单 Agent。不要启动多 Agent。你的任务不是重新生成题目，而是按文件分批执行 Trae 标注，并保证每条数据符合甲方不可返修的质检要求。

        已生成的任务文件在 `D:\\workplace\\openclaw-trae\\out\\trae_marking`：

        - `account_1_rounds.csv`
        - `account_2_rounds.csv`
        - `account_3_rounds.csv`

        三台电脑分别运行对应的 `openclaw_account_X_prompt.md`。每台电脑只跑自己的账号文件，避免 Session ID 和提交记录混用。

        总规则：

        - 一个 task_id = 一个 Trae 新窗口；一个窗口只做一个任务，不混入无关对话。
        - 一轮 = 一次用户提示 + 一次模型回答 = 一条提交数据。
        - 预置 CSV 通常每个 task_id 3 轮；如果输出超长、异常结束、思考超限而需要“继续”，继续轮必须单独计入轮次和提交行。
        - 继续轮的 User Prompt 填 `实际继续提示词（上一轮完整 User Prompt）`，评价标准沿用上一轮用户需求。
        - 工程/网络故障不提交，重试同一 prompt；模型能力造成的中断才提交。
        - 同一 task_id 绝不超过 5 轮，到第 5 轮仍未完成就停止该任务，换新窗口。
        - 不生成假 Session ID，不预填满意度，不伪造 Trae 结果。
        - 每轮独立判断任务类型、业务领域、修改范围、完成度和满意度。
        - 满意时不满意原因必须为空；不满意时原因必须具体，至少包含“产物问题”或“过程问题”。
        - 原因提到核心产物 bug、无法运行、需求未覆盖时，任务通常不能标完成。
        - 每 10 条落盘一次；中断后从第一条缺失 Session ID 的记录继续。
        - 最终每账号目标输出 150 条提交行，三账号合计 450 条；如继续轮导致行数变化，优先保证真实轮次合规，不合并、不编造。
        """
    ).strip() + "\n"


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    windows, rows = build_rows()
    write_seed_projects()

    write_csv(OUT / "windows.csv", windows)
    write_csv(OUT / "all_rounds.csv", rows)
    write_jsonl(OUT / "all_rounds.jsonl", rows)

    for account in ["account_1", "account_2", "account_3"]:
        subset = [r for r in rows if r["account"] == account]
        write_csv(OUT / f"{account}_rounds.csv", subset)
        write_csv(OUT / f"{account}_submission_ready.csv", subset)
        (OUT / f"openclaw_{account}_prompt.md").write_text(account_prompt(account), encoding="utf-8")

    (OUT / "project_analysis.md").write_text(project_analysis(), encoding="utf-8")
    (OUT / "model_priority.md").write_text(model_priority_doc(), encoding="utf-8")
    (OUT / "runbook.md").write_text(runbook(), encoding="utf-8")
    (OUT / "openclaw_master_prompt.md").write_text(master_prompt(), encoding="utf-8")
    (OUT / "dataset_summary.md").write_text(summarize(rows, windows), encoding="utf-8")

    print(summarize(rows, windows))


if __name__ == "__main__":
    main()
