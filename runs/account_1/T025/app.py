import dash
from dash import dcc, html, dash_table
from dash.dependencies import Input, Output, State
import plotly.graph_objects as go
import plotly.express as px
import pandas as pd
from datetime import datetime, timedelta

from data_loader import (
    load_fulfillment_data,
    filter_data,
    calculate_ontime_rate_by_date,
    calculate_ontime_rate_by_warehouse,
    calculate_ontime_rate_by_carrier,
    get_exception_summary,
    get_exception_orders,
    get_unique_values,
    get_date_range,
    KPI_DEFINITIONS
)

external_stylesheets = [
    "https://cdn.jsdelivr.net/npm/bootstrap@5.1.3/dist/css/bootstrap.min.css"
]

app = dash.Dash(
    __name__,
    external_stylesheets=external_stylesheets,
    suppress_callback_exceptions=True
)
app.title = "MeridianOps Analytics Lab - 运营 KPI 看板"

DF_GLOBAL = load_fulfillment_data(use_sample=True, sample_params={"num_orders": 2000})

WAREHOUSES = get_unique_values(DF_GLOBAL, "warehouse")
CARRIERS = get_unique_values(DF_GLOBAL, "carrier")
START_DATE, END_DATE = get_date_range(DF_GLOBAL)


def create_empty_figure(message="暂无数据"):
    fig = go.Figure()
    fig.add_annotation(
        text=message,
        xref="paper",
        yref="paper",
        showarrow=False,
        font=dict(size=16, color="#999999")
    )
    fig.update_layout(
        xaxis=dict(showgrid=False, showticklabels=False, zeroline=False),
        yaxis=dict(showgrid=False, showticklabels=False, zeroline=False),
        plot_bgcolor="rgba(0,0,0,0)",
        paper_bgcolor="rgba(0,0,0,0)",
    )
    return fig


def create_ontime_trend_chart(df: pd.DataFrame):
    daily_stats = calculate_ontime_rate_by_date(df)
    
    if daily_stats.empty:
        return create_empty_figure("当前筛选条件下暂无配送数据")
    
    fig = go.Figure()
    
    fig.add_trace(
        go.Scatter(
            x=daily_stats["order_date"],
            y=daily_stats["ontime_rate"],
            mode="lines+markers",
            name="准时率",
            line=dict(color="#1f77b4", width=2),
            marker=dict(size=6, color="#1f77b4"),
            hovertemplate=(
                "日期: %{x}<br>"
                "准时率: %{y}%<br>"
                "<extra></extra>"
            )
        )
    )
    
    avg_ontime_rate = daily_stats["ontime_rate"].mean().round(2)
    
    fig.add_hline(
        y=avg_ontime_rate,
        line_dash="dash",
        line_color="#ff7f0e",
        annotation_text=f"平均值: {avg_ontime_rate}%",
        annotation_position="right"
    )
    
    fig.update_layout(
        title="准时率趋势",
        xaxis_title="日期",
        yaxis_title="准时率 (%)",
        yaxis=dict(range=[0, 100]),
        hovermode="x unified",
        showlegend=False,
        height=350
    )
    
    return fig


def create_warehouse_performance_chart(df: pd.DataFrame):
    warehouse_stats = calculate_ontime_rate_by_warehouse(df)
    
    if warehouse_stats.empty:
        return create_empty_figure("当前筛选条件下暂无仓库数据")
    
    fig = px.bar(
        warehouse_stats,
        x="warehouse",
        y="ontime_rate",
        color="ontime_rate",
        color_continuous_scale="Blues",
        text="ontime_rate",
        hover_data={
            "warehouse": True,
            "ontime_rate": True,
            "total_orders": True,
            "ontime_orders": True
        }
    )
    
    fig.update_layout(
        title="仓库准时率排名",
        xaxis_title="仓库",
        yaxis_title="准时率 (%)",
        yaxis=dict(range=[0, 100]),
        coloraxis_showscale=False,
        height=350
    )
    
    fig.update_traces(
        texttemplate="%{text}%",
        textposition="outside"
    )
    
    return fig


def create_carrier_performance_chart(df: pd.DataFrame):
    carrier_stats = calculate_ontime_rate_by_carrier(df)
    
    if carrier_stats.empty:
        return create_empty_figure("当前筛选条件下暂无承运商数据")
    
    fig = px.bar(
        carrier_stats,
        x="ontime_rate",
        y="carrier",
        color="ontime_rate",
        color_continuous_scale="Greens",
        text="ontime_rate",
        orientation="h",
        hover_data={
            "carrier": True,
            "ontime_rate": True,
            "total_orders": True,
            "ontime_orders": True
        }
    )
    
    fig.update_layout(
        title="承运商准时率排名",
        xaxis_title="准时率 (%)",
        yaxis_title="承运商",
        xaxis=dict(range=[0, 100]),
        coloraxis_showscale=False,
        height=350
    )
    
    fig.update_traces(
        texttemplate="%{text}%",
        textposition="outside"
    )
    
    return fig


def create_exception_distribution_chart(df: pd.DataFrame):
    exception_summary = get_exception_summary(df)
    
    if exception_summary.empty:
        return create_empty_figure("当前筛选条件下暂无异常订单")
    
    fig = px.pie(
        exception_summary,
        values="count",
        names="exception_type",
        color_discrete_sequence=px.colors.qualitative.Set3,
        hole=0.4,
        hover_data={
            "exception_type": True,
            "count": True,
            "percentage": True
        }
    )
    
    fig.update_layout(
        title="异常类型分布",
        height=350
    )
    
    fig.update_traces(
        textinfo="percent+label",
        textposition="inside"
    )
    
    return fig


def create_kpi_cards(df: pd.DataFrame):
    if df.empty:
        return [
            {"title": "总订单数", "value": "0", "color": "#1f77b4"},
            {"title": "准时率", "value": "0%", "color": "#2ca02c"},
            {"title": "异常订单数", "value": "0", "color": "#ff7f0e"},
            {"title": "异常率", "value": "0%", "color": "#d62728"}
        ]
    
    total_orders = len(df)
    ontime_orders = df["on_time"].sum()
    exception_orders = df["is_exception"].sum()
    
    ontime_rate = (ontime_orders / total_orders * 100).round(2) if total_orders > 0 else 0
    exception_rate = (exception_orders / total_orders * 100).round(2) if total_orders > 0 else 0
    
    return [
        {"title": "总订单数", "value": f"{total_orders:,}", "color": "#1f77b4"},
        {"title": "准时率", "value": f"{ontime_rate}%", "color": "#2ca02c"},
        {"title": "异常订单数", "value": f"{exception_orders:,}", "color": "#ff7f0e"},
        {"title": "异常率", "value": f"{exception_rate}%", "color": "#d62728"}
    ]


app.layout = html.Div([
    html.Div([
        html.H1("MeridianOps Analytics Lab", className="text-white text-center mb-0"),
        html.P("运营 KPI 看板", className="text-white-50 text-center mt-1 mb-0")
    ], className="bg-primary py-3 mb-4"),
    
    html.Div([
        html.Div([
            html.H5("筛选条件", className="mb-3"),
            html.Div([
                html.Div([
                    html.Label("仓库", className="form-label"),
                    dcc.Dropdown(
                        id="warehouse-dropdown",
                        options=[{"label": wh, "value": wh} for wh in WAREHOUSES],
                        value=None,
                        multi=True,
                        placeholder="选择仓库（可选）",
                        className="mb-3"
                    )
                ], className="col-md-3"),
                
                html.Div([
                    html.Label("承运商", className="form-label"),
                    dcc.Dropdown(
                        id="carrier-dropdown",
                        options=[{"label": c, "value": c} for c in CARRIERS],
                        value=None,
                        multi=True,
                        placeholder="选择承运商（可选）",
                        className="mb-3"
                    )
                ], className="col-md-3"),
                
                html.Div([
                    html.Label("开始日期", className="form-label"),
                    dcc.DatePickerSingle(
                        id="start-date-picker",
                        date=START_DATE,
                        display_format="YYYY-MM-DD",
                        className="w-100"
                    )
                ], className="col-md-3"),
                
                html.Div([
                    html.Label("结束日期", className="form-label"),
                    dcc.DatePickerSingle(
                        id="end-date-picker",
                        date=END_DATE,
                        display_format="YYYY-MM-DD",
                        className="w-100"
                    )
                ], className="col-md-3")
            ], className="row"),
            
            html.Div([
                html.Button(
                    "重置筛选",
                    id="reset-button",
                    className="btn btn-outline-secondary",
                    n_clicks=0
                )
            ], className="mt-3")
        ], className="card p-4 mb-4")
    ]),
    
    html.Div(id="kpi-cards-row", className="row mb-4"),
    
    html.Div([
        html.Div([
            html.Div([
                dcc.Graph(id="ontime-trend-chart")
            ], className="card p-3 mb-4")
        ], className="col-md-12")
    ], className="row"),
    
    html.Div([
        html.Div([
            html.Div([
                dcc.Graph(id="warehouse-performance-chart")
            ], className="card p-3")
        ], className="col-md-6"),
        
        html.Div([
            html.Div([
                dcc.Graph(id="carrier-performance-chart")
            ], className="card p-3")
        ], className="col-md-6")
    ], className="row mb-4"),
    
    html.Div([
        html.Div([
            html.Div([
                dcc.Graph(id="exception-distribution-chart")
            ], className="card p-3")
        ], className="col-md-4"),
        
        html.Div([
            html.Div([
                html.H5("异常订单明细", className="mb-3"),
                html.Div([
                    html.Label("筛选异常类型", className="form-label"),
                    dcc.Dropdown(
                        id="exception-type-dropdown",
                        options=[],
                        value=None,
                        placeholder="选择异常类型（可选）",
                        className="mb-3"
                    )
                ]),
                dash_table.DataTable(
                    id="exception-orders-table",
                    columns=[
                        {"name": "订单号", "id": "order_id"},
                        {"name": "下单日期", "id": "order_date"},
                        {"name": "仓库", "id": "warehouse"},
                        {"name": "承运商", "id": "carrier"},
                        {"name": "异常类型", "id": "exception_type"},
                        {"name": "异常原因", "id": "exception_reason"},
                        {"name": "订单金额", "id": "order_value"}
                    ],
                    page_size=10,
                    style_table={"overflowX": "auto"},
                    style_cell={
                        "textAlign": "left",
                        "padding": "8px",
                        "fontSize": "12px"
                    },
                    style_header={
                        "backgroundColor": "#f8f9fa",
                        "fontWeight": "bold"
                    },
                    style_data_conditional=[
                        {
                            "if": {"row_index": "odd"},
                            "backgroundColor": "#f8f9fa"
                        }
                    ]
                ),
                html.Div(id="empty-table-message", className="text-center text-muted mt-3")
            ], className="card p-3")
        ], className="col-md-8")
    ], className="row mb-4"),
    
    html.Div([
        html.Div([
            html.Div([
                html.H5("KPI 口径说明", className="mb-3"),
                html.Button(
                    "展开/收起说明",
                    id="toggle-definitions-button",
                    className="btn btn-outline-info btn-sm mb-3",
                    n_clicks=0
                ),
                html.Div(
                    id="kpi-definitions-content",
                    children=[
                        html.Div([
                            html.H6("准时率", className="text-primary"),
                            html.P([
                                html.Strong("计算公式："), 
                                KPI_DEFINITIONS["准时率"]["计算公式"]
                            ]),
                            html.P([
                                html.Strong("数据口径："), 
                                KPI_DEFINITIONS["准时率"]["数据口径"]
                            ]),
                            html.P([
                                html.Strong("统计维度："), 
                                KPI_DEFINITIONS["准时率"]["统计维度"]
                            ])
                        ], className="mb-4"),
                        
                        html.Div([
                            html.H6("异常订单", className="text-warning"),
                            html.Strong("类型说明："),
                            html.Ul([
                                html.Li(item) for item in KPI_DEFINITIONS["异常订单"]["类型说明"]
                            ]),
                            html.P([
                                html.Strong("处理流程："), 
                                KPI_DEFINITIONS["异常订单"]["处理流程"]
                            ]),
                            html.P([
                                html.Strong("数据来源："), 
                                KPI_DEFINITIONS["异常订单"]["数据来源"]
                            ])
                        ], className="mb-4"),
                        
                        html.Div([
                            html.H6("筛选器联动逻辑", className="text-info"),
                            html.P([
                                html.Strong("仓库："), 
                                KPI_DEFINITIONS["筛选器联动逻辑"]["仓库"]
                            ]),
                            html.P([
                                html.Strong("承运商："), 
                                KPI_DEFINITIONS["筛选器联动逻辑"]["承运商"]
                            ]),
                            html.P([
                                html.Strong("日期范围："), 
                                KPI_DEFINITIONS["筛选器联动逻辑"]["日期范围"]
                            ]),
                            html.P([
                                html.Strong("联动规则："), 
                                KPI_DEFINITIONS["筛选器联动逻辑"]["联动规则"]
                            ])
                        ])
                    ],
                    style={"display": "none"}
                )
            ], className="card p-3")
        ], className="col-md-12")
    ], className="row mb-4"),
    
    html.Footer([
        html.P("MeridianOps Analytics Lab © 2025", className="text-center text-muted")
    ], className="py-3")
])


@app.callback(
    [
        Output("warehouse-dropdown", "value"),
        Output("carrier-dropdown", "value"),
        Output("start-date-picker", "date"),
        Output("end-date-picker", "date")
    ],
    [Input("reset-button", "n_clicks")]
)
def reset_filters(n_clicks):
    if n_clicks > 0:
        return None, None, START_DATE, END_DATE
    return dash.no_update, dash.no_update, dash.no_update, dash.no_update


@app.callback(
    Output("kpi-definitions-content", "style"),
    [Input("toggle-definitions-button", "n_clicks")]
)
def toggle_definitions(n_clicks):
    if n_clicks % 2 == 1:
        return {"display": "block"}
    return {"display": "none"}


@app.callback(
    [
        Output("kpi-cards-row", "children"),
        Output("ontime-trend-chart", "figure"),
        Output("warehouse-performance-chart", "figure"),
        Output("carrier-performance-chart", "figure"),
        Output("exception-distribution-chart", "figure"),
        Output("exception-type-dropdown", "options"),
        Output("exception-type-dropdown", "value"),
        Output("exception-orders-table", "data"),
        Output("empty-table-message", "children")
    ],
    [
        Input("warehouse-dropdown", "value"),
        Input("carrier-dropdown", "value"),
        Input("start-date-picker", "date"),
        Input("end-date-picker", "date"),
        Input("exception-type-dropdown", "value")
    ]
)
def update_dashboard(
    selected_warehouses,
    selected_carriers,
    start_date,
    end_date,
    selected_exception_type
):
    filtered_df = filter_data(
        DF_GLOBAL,
        warehouses=selected_warehouses,
        carriers=selected_carriers,
        start_date=start_date,
        end_date=end_date
    )
    
    kpi_cards_data = create_kpi_cards(filtered_df)
    kpi_cards = []
    for card in kpi_cards_data:
        kpi_cards.append(
            html.Div([
                html.Div([
                    html.P(card["title"], className="text-muted mb-1"),
                    html.H3(card["value"], className="mb-0", style={"color": card["color"]})
                ], className="card-body text-center")
            ], className="col-md-3 card p-0 m-1 flex-grow-1")
        )
    
    ontime_trend_fig = create_ontime_trend_chart(filtered_df)
    warehouse_fig = create_warehouse_performance_chart(filtered_df)
    carrier_fig = create_carrier_performance_chart(filtered_df)
    exception_fig = create_exception_distribution_chart(filtered_df)
    
    exception_summary = get_exception_summary(filtered_df)
    exception_type_options = []
    if not exception_summary.empty:
        exception_type_options = [
            {"label": et, "value": et} 
            for et in exception_summary["exception_type"].tolist()
        ]
    
    available_type_values = [opt["value"] for opt in exception_type_options]
    if selected_exception_type is not None and selected_exception_type not in available_type_values:
        selected_exception_type = None
    
    exception_orders = get_exception_orders(filtered_df, selected_exception_type)
    
    table_data = []
    empty_message = ""
    
    if exception_orders.empty:
        if selected_exception_type:
            empty_message = f"当前筛选条件下暂无「{selected_exception_type}」类型的异常订单"
        else:
            empty_message = "当前筛选条件下暂无异常订单"
    else:
        table_data = exception_orders.to_dict("records")
    
    return (
        kpi_cards,
        ontime_trend_fig,
        warehouse_fig,
        carrier_fig,
        exception_fig,
        exception_type_options,
        selected_exception_type,
        table_data,
        empty_message
    )


if __name__ == "__main__":
    app.run_server(debug=True, port=8050)
