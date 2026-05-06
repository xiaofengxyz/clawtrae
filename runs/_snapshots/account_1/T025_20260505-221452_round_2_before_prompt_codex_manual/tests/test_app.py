import pandas as pd
import sys
import os
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from data_loader import (
    summarize_kpis,
    generate_sample_fulfillment_data
)


def test_summarize_kpis_counts_rows():
    assert summarize_kpis(pd.DataFrame([{"late": False}]))["rows"] == 1


def test_summarize_kpis_returns_columns():
    df = pd.DataFrame({
        "col1": [1, 2],
        "col2": ["a", "b"]
    })
    result = summarize_kpis(df)
    assert "col1" in result["columns"]
    assert "col2" in result["columns"]


def test_summarize_kpis_with_sample_data():
    df = generate_sample_fulfillment_data(num_orders=100)
    result = summarize_kpis(df)
    assert result["rows"] == 100
    assert "order_id" in result["columns"]
