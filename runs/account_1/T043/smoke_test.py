#!/usr/bin/env python3
import sys
from pathlib import Path
from config import Config, ConfigError
from app import run_pipeline, DataLoadError


def create_sample_data(data_dir: Path):
    data_dir.mkdir(exist_ok=True)
    sample_data = data_dir / "events.csv"
    if not sample_data.exists():
        sample_data.write_text("""late,order_id,amount
False,1001,29.99
True,1002,45.50
False,1003,12.75
""")
        print(f"✓ Created sample data at {sample_data}")
    return sample_data


def smoke_test():
    print("=" * 50)
    print("Analytics Lab - Smoke Test")
    print("=" * 50)
    
    try:
        config = Config()
        print(f"\n✓ Loaded configuration: {config}")
        
        try:
            config.validate_data_path()
            print("✓ Data path validation passed")
        except ConfigError:
            print("⚠️  Data path not found, creating sample data...")
            sample_data_dir = Path(config.data_dir).expanduser()
            create_sample_data(sample_data_dir)
            config.validate_data_path()
            print("✓ Data path validation passed after creating sample data")
        
        result = run_pipeline(config)
        print(f"\n✓ Pipeline executed successfully!")
        print(f"  - Rows loaded: {result['rows']}")
        print(f"  - Columns: {', '.join(result['columns'])}")
        
        print("\n" + "=" * 50)
        print("✅ Smoke Test PASSED")
        print("=" * 50)
        return 0
        
    except ConfigError as e:
        print("\n" + "=" * 50)
        print("❌ Configuration Error")
        print("=" * 50)
        print(f"Error: {str(e)}")
        print("\nTroubleshooting:")
        print("1. Copy .env.example to .env")
        print("2. Set DATA_DIR to a valid directory path")
        print("3. Ensure events.csv exists in that directory")
        return 1
        
    except DataLoadError as e:
        print("\n" + "=" * 50)
        print("❌ Data Load Error")
        print("=" * 50)
        print(f"Error: {str(e)}")
        return 1
        
    except Exception as e:
        print("\n" + "=" * 50)
        print("❌ Unexpected Error")
        print("=" * 50)
        print(f"Error: {str(e)}")
        print(f"Type: {type(e).__name__}")
        return 1


if __name__ == "__main__":
    sys.exit(smoke_test())
