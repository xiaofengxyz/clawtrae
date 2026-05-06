import dash
from dash import dcc, html, Input, Output, dash_table
import pandas as pd
import plotly.graph_objects as go

from data_layer import generate_sample_fulfillment_data, load_events
from computation_layer import (
    aggregate_by_dimension,
    detect_anomalies_with_context
)
from visualization_layer import (
    create_late_rate_timeseries,
    create_warehouse_carrier_heatmap,
    create_anomaly_bar_chart,
    create_summary_cards,
    create_empty_figure
)


app = dash.Dash(__name__, title='Analytics Lab - 异常履约检测')
server = app.server


df_raw = generate_sample_fulfillment_data()


app.layout = html.Div([
    html.Div([
        html.H1('📊 Analytics Lab - 异常履约检测', 
                style={'textAlign': 'center', 'color': '#1f2937', 'marginBottom': 30})
    ]),
    
    html.Div(id='summary-cards', style={'display': 'flex', 'gap': '20px', 'marginBottom': 30}),
    
    html.Div([
        html.Div([
            html.Label('选择维度聚合:', style={'fontWeight': 'bold'}),
            dcc.Dropdown(
                id='dimension-select',
                options=[
                    {'label': '日期', 'value': 'date'},
                    {'label': '仓库', 'value': 'warehouse'},
                    {'label': '承运商', 'value': 'carrier'},
                    {'label': '仓库+承运商', 'value': 'warehouse_carrier'}
                ],
                value='date',
                clearable=False
            )
        ], style={'flex': 1}),
        
        html.Div([
            html.Label('检测方法:', style={'fontWeight': 'bold'}),
            dcc.RadioItems(
                id='detection-method',
                options=[
                    {'label': 'Z-score', 'value': 'zscore'},
                    {'label': '分层阈值', 'value': 'tiered'}
                ],
                value='zscore',
                inline=True,
                style={'marginTop': 5}
            )
        ], style={'flex': 1, 'marginLeft': 20})
    ], style={'display': 'flex', 'marginBottom': 30}),
    
    html.Div([
        dcc.Graph(id='timeseries-chart'),
    ], style={'marginBottom': 30}),
    
    html.Div([
        dcc.Graph(id='warehouse-chart'),
        dcc.Graph(id='carrier-chart'),
    ], style={'display': 'grid', 'gridTemplateColumns': '1fr 1fr', 'gap': '20px', 'marginBottom': 30}),
    
    html.Div([
        html.H3('异常详情表', style={'marginBottom': 15}),
        html.Div(id='anomaly-table')
    ])
], style={'maxWidth': '1400px', 'margin': '0 auto', 'padding': '30px'})


@app.callback(
    [Output('summary-cards', 'children'),
     Output('timeseries-chart', 'figure'),
     Output('warehouse-chart', 'figure'),
     Output('carrier-chart', 'figure'),
     Output('anomaly-table', 'children')],
    [Input('dimension-select', 'value'),
     Input('detection-method', 'value')]
)
def update_dashboard(selected_dimension, detection_method):
    use_zscore = detection_method == 'zscore'
    
    df_timeseries = aggregate_by_dimension(df_raw, ['date'])
    df_timeseries = detect_anomalies_with_context(df_timeseries, ['date'], df_raw, use_zscore=use_zscore)
    
    df_warehouse = aggregate_by_dimension(df_raw, ['warehouse'])
    df_warehouse = detect_anomalies_with_context(df_warehouse, ['warehouse'], df_raw, use_zscore=use_zscore)
    
    df_carrier = aggregate_by_dimension(df_raw, ['carrier'])
    df_carrier = detect_anomalies_with_context(df_carrier, ['carrier'], df_raw, use_zscore=use_zscore)
    
    df_combined = aggregate_by_dimension(df_raw, ['warehouse', 'carrier'])
    df_combined = detect_anomalies_with_context(df_combined, ['warehouse', 'carrier'], df_raw, use_zscore=use_zscore)
    
    # 根据选择的维度决定显示哪个数据的异常
    if selected_dimension == 'date':
        anomalies_df = df_timeseries
    elif selected_dimension == 'warehouse':
        anomalies_df = df_warehouse
    elif selected_dimension == 'carrier':
        anomalies_df = df_carrier
    else:
        anomalies_df = df_combined
    
    summary = create_summary_cards(df_combined)
    
    summary_cards = [
        html.Div([
            html.H4('总订单数'),
            html.H2(f'{summary["total_orders"]:,}')
        ], style={
            'flex': 1, 'padding': '20px', 'background': '#f8fafc',
            'borderRadius': '8px', 'textAlign': 'center'
        }),
        html.Div([
            html.H4('整体延迟率'),
            html.H2(f'{summary["late_rate"]:.1%}', style={'color': '#dc2626' if summary["late_rate"] > 0.1 else '#059669'})
        ], style={
            'flex': 1, 'padding': '20px', 'background': '#f8fafc',
            'borderRadius': '8px', 'textAlign': 'center'
        }),
        html.Div([
            html.H4('异常数量'),
            html.H2(f'{int(summary["anomaly_count"])}', style={'color': '#dc2626' if summary["anomaly_count"] > 0 else '#059669'})
        ], style={
            'flex': 1, 'padding': '20px', 'background': '#f8fafc',
            'borderRadius': '8px', 'textAlign': 'center'
        }),
        html.Div([
            html.H4('平均延迟率'),
            html.H2(f'{summary["avg_late_rate"]:.1%}')
        ], style={
            'flex': 1, 'padding': '20px', 'background': '#f8fafc',
            'borderRadius': '8px', 'textAlign': 'center'
        })
    ]
    
    fig_timeseries = create_late_rate_timeseries(df_timeseries)
    
    fig_warehouse = create_anomaly_bar_chart(df_warehouse, 'warehouse', '各仓库延迟率')
    
    fig_carrier = create_anomaly_bar_chart(df_carrier, 'carrier', '各承运商延迟率')
    
    anomalies = anomalies_df[anomalies_df['is_anomaly']].copy() if 'is_anomaly' in anomalies_df.columns else pd.DataFrame()
    
    if not anomalies.empty:
        # 动态构建列
        display_cols = []
        table_columns = []
        
        # 添加维度列
        if 'date' in anomalies.columns:
            display_cols.append('date')
            table_columns.append({'name': '日期', 'id': 'date'})
        if 'warehouse' in anomalies.columns:
            display_cols.append('warehouse')
            table_columns.append({'name': '仓库', 'id': 'warehouse'})
        if 'carrier' in anomalies.columns:
            display_cols.append('carrier')
            table_columns.append({'name': '承运商', 'id': 'carrier'})
        
        # 添加通用列
        display_cols.extend(['total_orders', 'late_rate', 'severity', 'anomaly_explanation'])
        table_columns.extend([
            {'name': '订单数', 'id': 'total_orders'},
            {'name': '延迟率', 'id': 'late_rate'},
            {'name': '严重程度', 'id': 'severity'},
            {'name': '异常说明', 'id': 'anomaly_explanation'}
        ])
        
        table_df = anomalies[display_cols].copy()
        table_df['late_rate'] = table_df['late_rate'].apply(lambda x: f'{x:.1%}')
        # 格式化日期列（如果存在）
        if 'date' in table_df.columns:
            table_df['date'] = table_df['date'].astype(str)
        table_df = table_df.sort_values('severity', key=lambda x: x.map({'high': 0, 'medium': 1, 'low': 2}))
        
        anomaly_table = dash_table.DataTable(
            data=table_df.to_dict('records'),
            columns=table_columns,
            style_table={'overflowX': 'auto'},
            style_header={'backgroundColor': '#f1f5f9', 'fontWeight': 'bold'},
            style_data_conditional=[
                {
                    'if': {'filter_query': '{severity} = "high"'},
                    'backgroundColor': '#fee2e2',
                    'color': '#991b1b'
                },
                {
                    'if': {'filter_query': '{severity} = "medium"'},
                    'backgroundColor': '#fef3c7',
                    'color': '#92400e'
                }
            ]
        )
    else:
        anomaly_table = html.Div('🎉 当前无异常！', style={
            'textAlign': 'center', 'padding': '40px',
            'color': '#059669', 'fontSize': '18px'
        })
    
    return summary_cards, fig_timeseries, fig_warehouse, fig_carrier, anomaly_table


if __name__ == '__main__':
    app.run_server(debug=True)
