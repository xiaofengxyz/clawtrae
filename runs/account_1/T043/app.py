import pandas as pd
from pathlib import Path
from datetime import datetime, timezone
from config import Config, ConfigError


class DataLoadError(Exception):
    pass


def load_events(path: Path) -> pd.DataFrame:
    try:
        if not path.exists():
            raise DataLoadError(f"File not found: {path}")
        return pd.read_csv(path)
    except pd.errors.EmptyDataError:
        raise DataLoadError(f"File is empty: {path}") from None
    except pd.errors.ParserError as e:
        raise DataLoadError(f"Failed to parse CSV file {path}: {str(e)}") from e
    except Exception as e:
        if not isinstance(e, DataLoadError):
            raise DataLoadError(f"Failed to load events from {path}: {str(e)}") from e
        raise


def process_timestamps(df: pd.DataFrame) -> pd.DataFrame:
    if 'timestamp' not in df.columns:
        return df
    
    df = df.copy()
    df['timestamp'] = pd.to_datetime(df['timestamp'], utc=True)
    return df


def aggregate_by_day_utc(df: pd.DataFrame) -> pd.DataFrame:
    if 'timestamp' not in df.columns:
        raise ValueError("DataFrame must have 'timestamp' column for aggregation")
    
    df = process_timestamps(df)
    df['date_utc'] = df['timestamp'].dt.date
    agg = df.groupby('date_utc').agg({
        'order_id': 'count',
        'amount': 'sum',
        'late': lambda x: (x == True).sum()
    }).rename(columns={
        'order_id': 'total_orders',
        'amount': 'total_amount',
        'late': 'late_orders'
    }).reset_index()
    
    return agg


def aggregate_by_day_local(df: pd.DataFrame, tz: str = None) -> pd.DataFrame:
    if 'timestamp' not in df.columns:
        raise ValueError("DataFrame must have 'timestamp' column for aggregation")
    
    df = process_timestamps(df)
    
    if tz:
        df['timestamp_local'] = df['timestamp'].dt.tz_convert(tz)
    else:
        df['timestamp_local'] = df['timestamp'].dt.tz_localize(None).dt.tz_localize(timezone.utc).dt.tz_convert(datetime.now().astimezone().tzinfo)
    
    df['date_local'] = df['timestamp_local'].dt.date
    agg = df.groupby('date_local').agg({
        'order_id': 'count',
        'amount': 'sum',
        'late': lambda x: (x == True).sum()
    }).rename(columns={
        'order_id': 'total_orders',
        'amount': 'total_amount',
        'late': 'late_orders'
    }).reset_index()
    
    return agg


def summarize_kpis(df: pd.DataFrame) -> dict:
    summary = {"rows": len(df), "columns": list(df.columns)}
    
    if 'timestamp' in df.columns:
        df = process_timestamps(df)
        summary['time_range'] = {
            'start': df['timestamp'].min().isoformat() if len(df) > 0 else None,
            'end': df['timestamp'].max().isoformat() if len(df) > 0 else None
        }
        
        try:
            agg_utc = aggregate_by_day_utc(df)
            summary['aggregation_utc'] = agg_utc.to_dict('records')
            
            agg_local = aggregate_by_day_local(df)
            summary['aggregation_local'] = agg_local.to_dict('records')
        except Exception as e:
            summary['aggregation_error'] = str(e)
    
    return summary


def run_pipeline(config: Config):
    try:
        config.validate_data_path()
        events_path = config.get_events_path()
        df = load_events(events_path)
        return summarize_kpis(df)
    except ConfigError as e:
        raise DataLoadError(f"Configuration error: {str(e)}") from e

