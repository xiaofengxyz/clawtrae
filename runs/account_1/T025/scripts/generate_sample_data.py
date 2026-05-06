import argparse
import sys
from pathlib import Path
from datetime import datetime, timedelta

project_root = Path(__file__).parent.parent
sys.path.insert(0, str(project_root))

from data_loader import generate_sample_fulfillment_data


def main():
    parser = argparse.ArgumentParser(
        description="生成 Analytics Lab 样例数据",
        formatter_class=argparse.RawDescriptionHelpFormatter,
        epilog="""
示例用法:
  生成默认参数的样例数据（1000条订单，最近30天）:
    python -m scripts.generate_sample_data

  生成指定数量的订单:
    python -m scripts.generate_sample_data --num-orders 5000

  生成数据并保存到 CSV 文件:
    python -m scripts.generate_sample_data --output ./data/sample_data.csv

  生成自定义日期范围的数据:
    python -m scripts.generate_sample_data --start-date 2024-01-01 --end-date 2024-03-31
        """
    )
    
    parser.add_argument(
        "--num-orders", "-n",
        type=int,
        default=1000,
        help="生成的订单数量 (默认: 1000)"
    )
    
    parser.add_argument(
        "--start-date", "-s",
        type=str,
        default=None,
        help="开始日期 (格式: YYYY-MM-DD，默认: 30天前)"
    )
    
    parser.add_argument(
        "--end-date", "-e",
        type=str,
        default=None,
        help="结束日期 (格式: YYYY-MM-DD，默认: 今天)"
    )
    
    parser.add_argument(
        "--output", "-o",
        type=str,
        default=None,
        help="输出 CSV 文件路径 (可选，如果不指定则只打印统计信息)"
    )
    
    parser.add_argument(
        "--verbose", "-v",
        action="store_true",
        help="显示详细信息"
    )
    
    args = parser.parse_args()
    
    print("=" * 60)
    print("Analytics Lab 样例数据生成器")
    print("=" * 60)
    
    if args.start_date is None:
        args.start_date = (datetime.now() - timedelta(days=30)).strftime("%Y-%m-%d")
    if args.end_date is None:
        args.end_date = datetime.now().strftime("%Y-%m-%d")
    
    print(f"\n生成参数:")
    print(f"  订单数量: {args.num_orders}")
    print(f"  日期范围: {args.start_date} 至 {args.end_date}")
    
    print("\n正在生成数据...")
    df = generate_sample_fulfillment_data(
        start_date=args.start_date,
        end_date=args.end_date,
        num_orders=args.num_orders
    )
    
    print(f"\n数据生成完成!")
    print(f"  总行数: {len(df)}")
    print(f"  总列数: {len(df.columns)}")
    
    if args.verbose:
        print(f"\n列名: {', '.join(df.columns)}")
        print(f"\n数据统计:")
        print(f"  仓库数量: {df['warehouse'].nunique()}")
        print(f"  承运商数量: {df['carrier'].nunique()}")
        print(f"  城市数量: {df['city'].nunique()}")
        print(f"  准时率: {(df['on_time'].sum() / len(df) * 100):.2f}%")
        print(f"  异常订单率: {(df['is_exception'].sum() / len(df) * 100):.2f}%")
        print(f"\n前5行数据预览:")
        print(df.head())
    
    if args.output:
        output_path = Path(args.output)
        output_dir = output_path.parent
        
        if not output_dir.exists():
            print(f"\n创建输出目录: {output_dir}")
            output_dir.mkdir(parents=True, exist_ok=True)
        
        print(f"\n保存数据到: {output_path}")
        df.to_csv(output_path, index=False, encoding="utf-8-sig")
        file_size = output_path.stat().st_size / 1024
        print(f"  文件大小: {file_size:.2f} KB")
        
        print(f"\n提示: 此文件路径可用于应用程序:")
        print(f"  方法1: 设置环境变量 DATA_PATH={output_path}")
        print(f"  方法2: 在代码中使用 load_fulfillment_data(path='{output_path}')")
    
    print("\n" + "=" * 60)
    print("完成!")
    print("=" * 60)
    
    return 0


if __name__ == "__main__":
    sys.exit(main())
