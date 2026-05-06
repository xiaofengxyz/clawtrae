import pandas as pd


def load_events(path: str) -> pd.DataFrame:
    return pd.read_csv(path)


def summarize_kpis(df: pd.DataFrame) -> dict:
    return {"rows": len(df), "columns": list(df.columns)}
