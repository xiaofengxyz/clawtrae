import dash
from dash import dcc, html, Input, Output, dash_table, State, callback
import pandas as pd
import plotly.graph_objects as go

from data_layer import generate_sample_fulfillment_data, load_events
from data_quality_layer import (
    QualityEngine, 
    get_default_fulfillment_rules,
    RuleStatus,
    RuleSeverity
)
from visualization_layer import (
    create_quality_summary_pie,
    create_quality_rules_bar,
    create_quality_severity_bar,
    create_empty_figure
)

app = dash.Dash(__name__, title='数据质量监控看板')
server = app.server

df_raw = generate_sample_fulfillment_data()
engine = QualityEngine(get_default_fulfillment_rules())
summary = engine.run(df_raw)

app.layout = html.Div([
    html.Div([
        html.H1('📊 数据质量监控看板', 
                style={'textAlign': 'center', 'color': '#1f2937', 'marginBottom': 20}),
        html.Div(id='last-run-time', style={'textAlign': 'center', 'color': '#6b7280', 'marginBottom': 30})
    ]),
    
    html.Div(id='quality-summary-cards', style={'display': 'flex', 'gap': '20px', 'marginBottom': 30}),
    
    html.Div([
        html.Div([
            dcc.Graph(id='quality-pie-chart')
        ], style={'width': '50%'}),
        html.Div([
            dcc.Graph(id='quality-severity-chart')
        ], style={'width': '50%'})
    ], style={'display': 'flex', 'gap': '20px', 'marginBottom': 30}),
    
    html.Div([
        dcc.Graph(id='quality-rules-bar')
    ], style={'marginBottom': 30}),
    
    html.Div([
        html.H3('规则执行详情', style={'marginBottom': 15}),
        html.Div(id='rules-table')
    ], style={'marginBottom': 30}),
    
    html.Div([
        html.H3('坏数据样本', style={'marginBottom': 15}),
        html.Div([
            dcc.Dropdown(
                id='failed-rule-select',
                placeholder='选择失败的规则查看样本',
                style={'width': '50%', 'marginBottom': 15}
            )
        ]),
        html.Div(id='bad-sample-table')
    ]),
    
    dcc.Store(id='quality-summary-store')
], style={'maxWidth': '1400px', 'margin': '0 auto', 'padding': '30px'})


def get_summary_cards(summary):
    total_rules = summary.total_rules
    pass_rate = summary.overall_pass_rate
    
    cards = [
        html.Div([
            html.H4('总规则数'),
            html.H2(f'{total_rules}')
        ], style={
            'flex': '1', 'padding': '20px', 'background': '#f0f9ff',
            'borderRadius': '8px', 'textAlign': 'center'
        }),
        html.Div([
            html.H4('通过规则'),
            html.H2(f'{summary.passed_rules}', style={'color': '#059669'})
        ], style={
            'flex': '1', 'padding': '20px', 'background': '#f0fdf4',
            'borderRadius': '8px', 'textAlign': 'center'
        }),
        html.Div([
            html.H4('失败规则'),
            html.H2(f'{summary.failed_rules}', style={'color': '#dc2626' if summary.failed_rules > 0 else '#059669'})
        ], style={
            'flex': '1', 'padding': '20px', 'background': '#fef2f2' if summary.failed_rules > 0 else '#f0fdf4',
            'borderRadius': '8px', 'textAlign': 'center'
        }),
        html.Div([
            html.H4('总通过率'),
            html.H2(f'{pass_rate:.1%}', style={'color': '#059669' if pass_rate >= 0.8 else '#dc2626'})
        ], style={
            'flex': '1', 'padding': '20px', 'background': '#f0fdf4' if pass_rate >= 0.8 else '#fef2f2',
            'borderRadius': '8px', 'textAlign': 'center'
        }),
        html.Div([
            html.H4('坏数据条数'),
            html.H2(f'{summary.total_bad_records}', style={'color': '#dc2626' if summary.total_bad_records > 0 else '#059669'})
        ], style={
            'flex': '1', 'padding': '20px', 'background': '#fef2f2' if summary.total_bad_records > 0 else '#f0fdf4',
            'borderRadius': '8px', 'textAlign': 'center'
        })
    ]
    return cards


def get_rules_table(results):
    table_data = []
    for r in results:
        status_color = {
            RuleStatus.PASS: '#059669',
            RuleStatus.FAIL: '#dc2626',
            RuleStatus.SKIPPED: '#6b7280',
            RuleStatus.ERROR: '#7c3aed'
        }[r.status]
        
        table_data.append({
            '规则ID': r.rule_id,
            '规则名称': r.rule_name,
            '状态': r.status.value,
            '严重程度': r.severity.value,
            '总条数': r.total_count,
            '坏数据': r.bad_count,
            '通过率': f'{r.pass_rate:.1%}',
            '执行时间(ms)': f'{r.execution_time_ms:.2f}',
            '说明': r.message
        })
    
    return dash_table.DataTable(
        data=table_data,
        columns=[{'name': k, 'id': k} for k in table_data[0].keys()],
        style_table={'overflowX': 'auto'},
        style_header={'backgroundColor': '#f1f5f9', 'fontWeight': 'bold'},
        style_data_conditional=[
            {
                'if': {'filter_query': '{状态} = "fail"'},
                'backgroundColor': '#fee2e2'
            },
            {
                'if': {'filter_query': '{状态} = "pass"'},
                'backgroundColor': '#dcfce7'
            },
            {
                'if': {'filter_query': '{状态} = "error"'},
                'backgroundColor': '#f3e8ff'
            },
            {
                'if': {'filter_query': '{状态} = "skipped"'},
                'backgroundColor': '#f3f4f6'
            }
        ],
        page_size=10
    )


@app.callback(
    [Output('quality-summary-cards', 'children'),
     Output('quality-pie-chart', 'figure'),
     Output('quality-severity-chart', 'figure'),
     Output('quality-rules-bar', 'figure'),
     Output('rules-table', 'children'),
     Output('failed-rule-select', 'options'),
     Output('last-run-time', 'children'),
     Output('quality-summary-store', 'data')],
    [Input('quality-summary-store', 'data')]
)
def update_quality_dashboard(_):
    global summary
    df = generate_sample_fulfillment_data()
    summary = engine.run(df)
    
    cards = get_summary_cards(summary)
    
    pie_fig = create_quality_summary_pie(summary)
    severity_fig = create_quality_severity_bar(summary.results)
    rules_fig = create_quality_rules_bar(summary.results)
    
    rules_table = get_rules_table(summary.results)
    
    failed_rules = [
        {'label': r.rule_name, 'value': r.rule_id}
        for r in summary.results 
        if r.status == RuleStatus.FAIL and len(r.bad_sample) > 0
    ]
    
    last_run = f"最后运行时间: {summary.run_timestamp.strftime('%Y-%m-%d %H:%M:%S')}"
    
    return cards, pie_fig, severity_fig, rules_fig, rules_table, failed_rules, last_run, None


@app.callback(
    Output('bad-sample-table', 'children'),
    [Input('failed-rule-select', 'value')]
)
def update_bad_sample(selected_rule_id):
    if not selected_rule_id:
        return html.Div('请选择一个失败的规则查看坏数据样本', style={
            'textAlign': 'center', 'padding': '40px', 'color': '#9ca3af'
        })
    
    rule_result = None
    for r in summary.results:
        if r.rule_id == selected_rule_id:
            rule_result = r
            break
    
    if not rule_result or not rule_result.bad_sample:
        return html.Div('该规则没有坏数据样本', style={
            'textAlign': 'center', 'padding': '40px', 'color': '#9ca3af'
        })
    
    sample_df = pd.DataFrame(rule_result.bad_sample)
    
    return dash_table.DataTable(
        data=sample_df.to_dict('records'),
        columns=[{'name': k, 'id': k} for k in sample_df.columns],
        style_table={'overflowX': 'auto'},
        style_header={'backgroundColor': '#f1f5f9', 'fontWeight': 'bold'},
        style_data={'backgroundColor': '#fef2f2'},
        page_size=5
    )


if __name__ == '__main__':
    app.run_server(debug=True, port=8051)
