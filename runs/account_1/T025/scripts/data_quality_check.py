import argparse
import sys
from pathlib import Path
import json

project_root = Path(__file__).parent.parent
sys.path.insert(0, str(project_root))

from data_loader import (
    load_fulfillment_data,
    check_data_quality,
    format_quality_report,
    generate_sample_fulfillment_data
)


def main():
    parser = argparse.ArgumentParser(
        description="Analytics Lab 数据质量检查工具",
        formatter_class=argparse.RawDescriptionHelpFormatter,
        epilog="""
示例用法:
  使用默认示例数据进行检查:
    python -m scripts.data_quality_check

  检查指定的 CSV 文件:
    python -m scripts.data_quality_check --data-path ./data/sample_data.csv

  输出 JSON 格式的报告:
    python -m scripts.data_quality_check --json

  生成自定义样本数据并检查:
    python -m scripts.data_quality_check --sample-orders 5000
        """
    )
    
    parser.add_argument(
        "--data-path", "-d",
        type=str,
        default=None,
        help="数据文件路径 (CSV 格式)，如果不指定则使用示例数据"
    )
    
    parser.add_argument(
        "--sample-orders", "-n",
        type=int,
        default=1000,
        help="生成的示例订单数量 (默认: 1000)"
    )
    
    parser.add_argument(
        "--json", "-j",
        action="store_true",
        help="输出 JSON 格式的报告"
    )
    
    parser.add_argument(
        "--output", "-o",
        type=str,
        default=None,
        help="将报告保存到指定文件路径"
    )
    
    parser.add_argument(
        "--fail-on-error",
        action="store_true",
        help="发现错误时返回非零退出码"
    )
    
    args = parser.parse_args()
    
    print("=" * 70)
    print("Analytics Lab 数据质量检查")
    print("=" * 70)
    
    if args.data_path:
        data_path = Path(args.data_path)
        if not data_path.exists():
            print(f"\n错误: 数据文件不存在: {data_path}")
            return 1
        
        print(f"\n加载数据文件: {data_path}")
        df = load_fulfillment_data(path=str(data_path), use_sample=False)
    else:
        print(f"\n使用示例数据 (订单数: {args.sample_orders})")
        df = generate_sample_fulfillment_data(num_orders=args.sample_orders)
    
    print(f"\n正在执行数据质量检查...")
    report = check_data_quality(df)
    
    if args.json:
        report_output = json.dumps(report, indent=2, ensure_ascii=False)
    else:
        report_output = format_quality_report(report)
    
    if args.output:
        output_path = Path(args.output)
        output_dir = output_path.parent
        
        if not output_dir.exists():
            print(f"\n创建输出目录: {output_dir}")
            output_dir.mkdir(parents=True, exist_ok=True)
        
        print(f"\n保存报告到: {output_path}")
        with open(output_path, "w", encoding="utf-8") as f:
            f.write(report_output)
    else:
        print("\n" + report_output)
    
    if args.fail_on_error and report["summary"]["errors"] > 0:
        print(f"\n检查失败，发现 {report['summary']['errors']} 个错误")
        return 1
    
    return 0


if __name__ == "__main__":
    sys.exit(main())
