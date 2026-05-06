import pandas as pd

from app import summarize_kpis


def test_summarize_kpis_counts_rows():
    assert summarize_kpis(pd.DataFrame([{"late": False}]))["rows"] == 1
