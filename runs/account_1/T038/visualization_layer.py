import pandas as pd
import plotly.graph_objects as go
import plotly.express as px
from plotly.subplots import make_subplots
from typing import Optional, Dict, List, Tuple


def create_empty_figure(message: str = "暂无数据") -> go.Figure:
    fig = go.Figure()
    fig.update_layout(
        annotations=[{
            'text': message,
            'xref': 'paper',
            'yref': 'paper',
            'showarrow': False,
            'font': {'size': 20, 'color': '#9ca3af'}
        }],
        xaxis={'visible': False},
        yaxis={'visible': False},
        plot_bgcolor='white',
        paper_bgcolor='white',
        height=400
    )
    return fig


def create_late_rate_timeseries(
    df: pd.DataFrame,
    title: str = "延迟率趋势",
    y_title: str = "延迟率"
) -> go.Figure:
    if df.empty or 'date' not in df.columns:
        return create_empty_figure("暂无时间序列数据")
    
    df_sorted = df.sort_values('date')
    
    fig = go.Figure()
    
    fig.add_trace(go.Scatter(
        x=df_sorted['date'],
        y=df_sorted['late_rate'],
        mode='lines+markers',
        name='延迟率',
        line={'color': '#3b82f6', 'width': 2},
        marker={'size': 8}
    ))
    
    if 'is_anomaly' in df_sorted.columns:
        anomalies = df_sorted[df_sorted['is_anomaly']]
        if not anomalies.empty:
            fig.add_trace(go.Scatter(
                x=anomalies['date'],
                y=anomalies['late_rate'],
                mode='markers',
                name='异常点',
                marker={
                    'size': 12,
                    'color': '#ef4444',
                    'symbol': 'circle-open',
                    'line': {'width': 3}
                },
                text=anomalies['anomaly_explanation'] if 'anomaly_explanation' in anomalies.columns else None,
                hovertemplate='<b>日期:</b> %{x}<br><b>延迟率:</b> %{y:.1%}<br><b>说明:</b> %{text}<extra></extra>'
            ))
    
    fig.update_layout(
        title=title,
        xaxis_title='日期',
        yaxis_title=y_title,
        yaxis_tickformat='.0%',
        hovermode='x unified',
        plot_bgcolor='white',
        paper_bgcolor='white',
        height=400,
        legend={'x': 0, 'y': 1}
    )
    
    fig.update_xaxes(showgrid=True, gridcolor='#e5e7eb')
    fig.update_yaxes(showgrid=True, gridcolor='#e5e7eb', range=[0, min(1, df_sorted['late_rate'].max() * 1.2)])
    
    return fig


def create_warehouse_carrier_heatmap(
    df: pd.DataFrame,
    x_col: str = 'warehouse',
    y_col: str = 'carrier',
    value_col: str = 'late_rate'
) -> go.Figure:
    if df.empty or x_col not in df.columns or y_col not in df.columns:
        return create_empty_figure("暂无热力图数据")
    
    pivot_df = df.pivot(index=y_col, columns=x_col, values=value_col)
    
    fig = go.Figure(data=go.Heatmap(
        z=pivot_df.values,
        x=pivot_df.columns,
        y=pivot_df.index,
        colorscale='RdYlGn_r',
        zmin=0,
        zmax=0.3,
        hovertemplate='<b>%{y}</b> → <b>%{x}</b><br>延迟率: %{z:.1%}<extra></extra>',
        colorbar={'title': '延迟率', 'tickformat': '.0%'}
    ))
    
    if 'is_anomaly' in df.columns:
        anomaly_df = df[df['is_anomaly']]
        for _, row in anomaly_df.iterrows():
            try:
                y_idx = list(pivot_df.index).index(row[y_col])
                x_idx = list(pivot_df.columns).index(row[x_col])
                fig.add_annotation(
                    x=x_idx,
                    y=y_idx,
                    text='⚠️',
                    showarrow=False,
                    font={'size': 18},
                    xref='x',
                    yref='y'
                )
            except ValueError:
                continue
    
    fig.update_layout(
        title=f'{y_col} vs {x_col} 延迟率热力图',
        xaxis_title=x_col,
        yaxis_title=y_col,
        plot_bgcolor='white',
        paper_bgcolor='white',
        height=400
    )
    
    return fig


def create_anomaly_bar_chart(
    df: pd.DataFrame,
    category_col: str,
    title: str = "各维度延迟率对比"
) -> go.Figure:
    if df.empty or category_col not in df.columns:
        return create_empty_figure("暂无柱状图数据")
    
    df_sorted = df.sort_values('late_rate', ascending=False)
    
    colors = []
    if 'severity' in df_sorted.columns:
        for severity in df_sorted['severity']:
            if severity == 'high':
                colors.append('#dc2626')
            elif severity == 'medium':
                colors.append('#f59e0b')
            else:
                colors.append('#3b82f6')
    else:
        colors = ['#3b82f6'] * len(df_sorted)
    
    fig = go.Figure(data=go.Bar(
        x=df_sorted[category_col],
        y=df_sorted['late_rate'],
        marker_color=colors,
        text=df_sorted['late_rate'].apply(lambda x: f'{x:.1%}'),
        textposition='outside',
        hovertemplate='<b>%{x}</b><br>延迟率: %{y:.1%}<extra></extra>'
    ))
    
    if 'anomaly_explanation' in df_sorted.columns:
        for i, (_, row) in enumerate(df_sorted.iterrows()):
            if row.get('is_anomaly', False):
                fig.add_annotation(
                    x=i,
                    y=row['late_rate'],
                    text='⚠️',
                    showarrow=True,
                    arrowhead=2,
                    ax=0,
                    ay=-40,
                    font={'size': 16}
                )
    
    fig.update_layout(
        title=title,
        xaxis_title=category_col,
        yaxis_title='延迟率',
        yaxis_tickformat='.0%',
        plot_bgcolor='white',
        paper_bgcolor='white',
        height=400
    )
    
    fig.update_yaxes(showgrid=True, gridcolor='#e5e7eb', range=[0, min(1, df_sorted['late_rate'].max() * 1.3)])
    
    return fig


def create_summary_cards(
    df: pd.DataFrame
) -> Dict[str, float]:
    if df.empty:
        return {
            'total_orders': 0,
            'late_rate': 0,
            'anomaly_count': 0,
            'avg_late_rate': 0
        }
    
    total_orders = df['total_orders'].sum()
    total_late = df['late_orders'].sum()
    late_rate = total_late / total_orders if total_orders > 0 else 0
    avg_late_rate = df['late_rate'].mean()
    anomaly_count = df['is_anomaly'].sum() if 'is_anomaly' in df.columns else 0
    
    return {
        'total_orders': total_orders,
        'late_rate': late_rate,
        'anomaly_count': anomaly_count,
        'avg_late_rate': avg_late_rate
    }


def create_quality_summary_pie(summary) -> go.Figure:
    labels = ['通过', '失败', '跳过', '错误']
    values = [
        summary.passed_rules,
        summary.failed_rules,
        summary.skipped_rules,
        summary.error_rules
    ]
    colors = ['#059669', '#dc2626', '#6b7280', '#7c3aed']
    
    fig = go.Figure(data=[go.Pie(
        labels=labels,
        values=values,
        hole=0.4,
        marker_colors=colors,
        textinfo='label+percent',
        textposition='outside'
    )])
    
    fig.update_layout(
        title='规则执行状态分布',
        plot_bgcolor='white',
        paper_bgcolor='white',
        height=350
    )
    
    return fig


def create_quality_rules_bar(results) -> go.Figure:
    rule_names = [r.rule_name for r in results]
    pass_rates = [r.pass_rate for r in results]
    statuses = [r.status.value for r in results]
    
    colors = []
    for status in statuses:
        if status == 'pass':
            colors.append('#059669')
        elif status == 'fail':
            colors.append('#dc2626')
        elif status == 'error':
            colors.append('#7c3aed')
        else:
            colors.append('#6b7280')
    
    fig = go.Figure(data=[go.Bar(
        x=rule_names,
        y=pass_rates,
        marker_color=colors,
        text=[f'{r:.1%}' for r in pass_rates],
        textposition='outside',
        hovertemplate='<b>%{x}</b><br>通过率: %{y:.1%}<extra></extra>'
    )])
    
    fig.update_layout(
        title='各规则通过率',
        xaxis_title='规则名称',
        yaxis_title='通过率',
        yaxis_tickformat='.0%',
        yaxis_range=[0, 1.05],
        plot_bgcolor='white',
        paper_bgcolor='white',
        height=400,
        xaxis_tickangle=-45
    )
    
    return fig


def create_quality_severity_bar(results) -> go.Figure:
    severity_map = {}
    for r in results:
        if r.bad_count > 0:
            sev = r.severity.value
            severity_map[sev] = severity_map.get(sev, 0) + r.bad_count
    
    labels = list(severity_map.keys())
    values = list(severity_map.values())
    color_map = {
        'critical': '#dc2626',
        'error': '#f59e0b',
        'warning': '#3b82f6',
        'info': '#6b7280'
    }
    colors = [color_map.get(sev, '#6b7280') for sev in labels]
    
    fig = go.Figure(data=[go.Bar(
        x=labels,
        y=values,
        marker_color=colors,
        text=values,
        textposition='outside'
    )])
    
    fig.update_layout(
        title='按严重程度统计坏数据数量',
        xaxis_title='严重程度',
        yaxis_title='坏数据条数',
        plot_bgcolor='white',
        paper_bgcolor='white',
        height=350
    )
    
    return fig

