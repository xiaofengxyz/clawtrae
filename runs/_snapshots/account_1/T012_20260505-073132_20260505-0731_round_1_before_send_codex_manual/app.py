import pandas as pd

                def load_data(path: str) -> pd.DataFrame:
                    return pd.read_csv(path)

                def summarize(df: pd.DataFrame) -> dict:
                    return {"rows": len(df)}
