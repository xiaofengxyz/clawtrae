import subprocess
import sys
import os

def run_command(cmd):
    print(f"执行命令: {cmd}")
    print("-" * 60)
    try:
        result = subprocess.run(
            cmd,
            shell=True,
            capture_output=True,
            text=True,
            cwd=os.path.dirname(os.path.abspath(__file__))
        )
        print("标准输出:")
        print(result.stdout if result.stdout else "(无输出)")
        if result.stderr:
            print("\n标准错误:")
            print(result.stderr)
        print(f"\n返回码: {result.returncode}")
        return result.returncode == 0
    except Exception as e:
        print(f"执行失败: {e}")
        return False

if __name__ == '__main__':
    print("=" * 60)
    print("测试验证脚本")
    print("=" * 60)
    
    print("\n1. 测试导入模块...")
    try:
        import numpy as np
        from src.simulation import (
            fit_temperature_curve,
            generate_error_report,
            preprocess_temperature_data,
            DataPointStatus,
            FitResult
        )
        print("✅ 所有模块导入成功")
    except Exception as e:
        print(f"❌ 导入失败: {e}")
        sys.exit(1)
    
    print("\n2. 测试基本功能...")
    try:
        cycles = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]
        temperatures = [25.0 + 0.5 * x for x in cycles]
        
        fit_result, all_points = fit_temperature_curve(cycles, temperatures, degree=1)
        
        print(f"   拟合成功: {fit_result.success}")
        print(f"   系数: {fit_result.coefficients}")
        print(f"   R²: {fit_result.r_squared}")
        print("✅ 基本功能测试通过")
    except Exception as e:
        print(f"❌ 基本功能测试失败: {e}")
        import traceback
        traceback.print_exc()
        sys.exit(1)
    
    print("\n3. 测试缺失值处理...")
    try:
        cycles = [0, 1, 2, 3, 4, 5]
        temperatures = [25.0, None, 27.0, np.nan, 29.0, 30.0]
        
        fit_result, all_points = fit_temperature_curve(cycles, temperatures, degree=1)
        
        print(f"   拟合成功: {fit_result.success}")
        print(f"   有效点数: {fit_result.valid_points_count}")
        print(f"   系数包含NaN: {np.any(np.isnan(fit_result.coefficients)) if fit_result.coefficients is not None else 'N/A'}")
        
        missing_points = [p for p in all_points if p.status == DataPointStatus.MISSING]
        print(f"   缺失值点数: {len(missing_points)}")
        
        if len(missing_points) == 2 and fit_result.valid_points_count == 4:
            print("✅ 缺失值处理测试通过")
        else:
            print("❌ 缺失值处理测试失败")
    except Exception as e:
        print(f"❌ 缺失值处理测试失败: {e}")
        import traceback
        traceback.print_exc()
    
    print("\n4. 测试系数序列化...")
    try:
        import json
        
        cycles = list(range(10))
        temperatures = [25.0 + 2.0 * x + 0.1 * x**2 for x in cycles]
        
        fit_result, _ = fit_temperature_curve(cycles, temperatures, degree=2)
        
        export_data = {
            "coefficients": fit_result.coefficients.tolist(),
            "degree": fit_result.degree,
            "r_squared": fit_result.r_squared
        }
        
        json_str = json.dumps(export_data)
        print(f"   JSON序列化成功: {len(json_str)} 字符")
        
        loaded = json.loads(json_str)
        loaded_coeffs = np.array(loaded["coefficients"])
        
        if np.allclose(loaded_coeffs, fit_result.coefficients):
            print("✅ 系数序列化测试通过")
        else:
            print("❌ 系数序列化测试失败")
    except Exception as e:
        print(f"❌ 系数序列化测试失败: {e}")
        import traceback
        traceback.print_exc()
    
    print("\n" + "=" * 60)
    print("快速验证完成")
    print("=" * 60)
    print("\n现在运行完整的pytest测试...")
    print("=" * 60)
    
    run_command("python -m pytest tests/test_simulation.py -v --tb=short")
