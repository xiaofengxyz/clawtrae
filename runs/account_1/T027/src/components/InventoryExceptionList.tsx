import React, { useEffect, useState } from "react";
import {
  Table,
  Button,
  Space,
  Input,
  Select,
  DatePicker,
  Tag,
  Modal,
  Form,
  message,
  Card,
  Tooltip,
  Popconfirm,
  Spin,
} from "antd";
import {
  Search,
  RefreshCw,
  XCircle,
  User,
  FileSpreadsheet,
  Trash2,
  Filter,
} from "lucide-react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import type { ColumnsType } from "antd/es/table";
import type { InventoryException, User as UserType } from "../api/client";
import { inventoryExceptionApi } from "../api/client";
import { useOpsStore } from "../state/useOpsStore";
import { EmptyState } from "./EmptyState";

const { RangePicker } = DatePicker;
const { TextArea } = Input;

const exceptionTypeMap: Record<string, { label: string; color: string }> = {
  stock_shortage: { label: "库存短缺", color: "red" },
  overstock: { label: "库存积压", color: "orange" },
  damage: { label: "库存损坏", color: "purple" },
  expiration: { label: "即将过期", color: "gold" },
};

const statusMap: Record<string, { label: string; color: string }> = {
  open: { label: "待处理", color: "red" },
  processing: { label: "处理中", color: "blue" },
  closed: { label: "已关闭", color: "default" },
};

export function InventoryExceptionList() {
  const queryClient = useQueryClient();
  const [messageApi, contextHolder] = message.useMessage();

  const {
    filters,
    selectedIds,
    currentPageIds,
    permissions,
    setFilter,
    setFilters,
    toggleSelection,
    togglePageSelection,
    clearSelection,
    setCurrentPageIds,
    setPermissions,
    setLoading,
    setError,
  } = useOpsStore();

  const [isBatchCloseModalOpen, setIsBatchCloseModalOpen] = useState(false);
  const [isBatchAssignModalOpen, setIsBatchAssignModalOpen] = useState(false);
  const [isExportModalOpen, setIsExportModalOpen] = useState(false);
  const [form] = Form.useForm();
  const [assignForm] = Form.useForm();
  const [exportForm] = Form.useForm();

  const { data: permissionsData } = useQuery({
    queryKey: ["permissions"],
    queryFn: async () => {
      return await inventoryExceptionApi.checkPermissions();
    },
    staleTime: 5 * 60 * 1000,
  });

  useEffect(() => {
    if (permissionsData?.data) {
      setPermissions(permissionsData.data);
    }
  }, [permissionsData, setPermissions]);

  const { data: usersData } = useQuery({
    queryKey: ["users"],
    queryFn: async () => {
      return await inventoryExceptionApi.getUsers();
    },
    staleTime: 10 * 60 * 1000,
  });

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["inventoryExceptions", filters],
    queryFn: async () => {
      return await inventoryExceptionApi.getList({
        ...filters,
        page: filters.page || 1,
        pageSize: filters.pageSize || 10,
      });
    },
  });

  useEffect(() => {
    setLoading(isLoading);
    if (isError && error instanceof Error) {
      setError(error.message);
      messageApi.error(error.message);
    } else {
      setError(null);
    }
  }, [isLoading, isError, error, setLoading, setError, messageApi]);

  useEffect(() => {
    if (data?.data?.list) {
      const pageIds = data.data.list.map((item) => item.id);
      setCurrentPageIds(pageIds);
    }
  }, [data, setCurrentPageIds]);

  const batchCloseMutation = useMutation({
    mutationFn: async (params: { ids: string[]; reason: string }) => {
      return await inventoryExceptionApi.batchClose(params);
    },
    onSuccess: (result) => {
      if (result.data.success) {
        messageApi.success(`成功关闭 ${result.data.closedCount} 条异常记录`);
        if (result.data.failedIds.length > 0) {
          messageApi.warning(`以下 ${result.data.failedIds.length} 条记录关闭失败`);
        }
        queryClient.invalidateQueries({ queryKey: ["inventoryExceptions"] });
        clearSelection();
        setIsBatchCloseModalOpen(false);
        form.resetFields();
      } else {
        messageApi.error(`关闭失败，请检查后重试`);
      }
    },
    onError: (error: Error) => {
      messageApi.error(`批量关闭失败: ${error.message}`);
    },
  });

  const batchAssignMutation = useMutation({
    mutationFn: async (params: { ids: string[]; assigneeId: string; comment?: string }) => {
      return await inventoryExceptionApi.batchAssign(params);
    },
    onSuccess: (result) => {
      if (result.data.success) {
        messageApi.success(`成功分派 ${result.data.assignedCount} 条异常记录`);
        if (result.data.failedIds.length > 0) {
          messageApi.warning(`以下 ${result.data.failedIds.length} 条记录分派失败`);
        }
        queryClient.invalidateQueries({ queryKey: ["inventoryExceptions"] });
        clearSelection();
        setIsBatchAssignModalOpen(false);
        assignForm.resetFields();
      } else {
        messageApi.error(`分派失败，请检查后重试`);
      }
    },
    onError: (error: Error) => {
      messageApi.error(`批量分派失败: ${error.message}`);
    },
  });

  const exportMutation = useMutation({
    mutationFn: async (params: {
      ids?: string[];
      filters?: Record<string, string>;
      format: "excel" | "csv";
    }) => {
      return await inventoryExceptionApi.exportAudit(params);
    },
    onSuccess: (result) => {
      messageApi.success(`导出成功，文件: ${result.data.filename}`);
      if (result.data.downloadUrl) {
        window.open(result.data.downloadUrl, "_blank");
      }
      setIsExportModalOpen(false);
      exportForm.resetFields();
    },
    onError: (error: Error) => {
      messageApi.error(`导出失败: ${error.message}`);
    },
  });

  const handleTableChange = (pagination: {
    current?: number;
    pageSize?: number;
  }) => {
    setFilters({
      page: pagination.current || 1,
      pageSize: pagination.pageSize || 10,
    });
  };

  const handleSearch = () => {
    setFilters({ ...filters, page: 1 });
    refetch();
  };

  const handleReset = () => {
    setFilters({ page: 1, pageSize: 10 });
    clearSelection();
    refetch();
  };

  const handleBatchClose = () => {
    form.validateFields().then((values) => {
      const ids = Array.from(selectedIds);
      batchCloseMutation.mutate({ ids, reason: values.reason });
    });
  };

  const handleBatchAssign = () => {
    assignForm.validateFields().then((values) => {
      const ids = Array.from(selectedIds);
      batchAssignMutation.mutate({
        ids,
        assigneeId: values.assigneeId,
        comment: values.comment,
      });
    });
  };

  const handleExport = () => {
    exportForm.validateFields().then((values) => {
      const params: {
        ids?: string[];
        filters?: Record<string, string>;
        format: "excel" | "csv";
      } = {
        format: values.format,
      };

      if (values.scope === "selected" && selectedIds.size > 0) {
        params.ids = Array.from(selectedIds);
      } else {
        const filterParams: Record<string, string> = {};
        Object.entries(filters).forEach(([key, value]) => {
          if (value !== undefined && value !== null && value !== "") {
            filterParams[key] = String(value);
          }
        });
        params.filters = filterParams;
      }

      exportMutation.mutate(params);
    });
  };

  const rowSelection = {
    selectedRowKeys: Array.from(selectedIds),
    onChange: (selectedRowKeys: React.Key[]) => {
      const newSelectedIds = new Set<string>();
      selectedRowKeys.forEach((key) => newSelectedIds.add(String(key)));
    },
    onSelect: (record: InventoryException) => {
      toggleSelection(record.id);
    },
    onSelectAll: (selected: boolean, selectedRows: InventoryException[]) => {
      const selectableRows = selectedRows.filter((row) => row.status !== "closed");
      const pageIds = selectableRows.map((row) => row.id);
      togglePageSelection(pageIds);
    },
    getCheckboxProps: (record: InventoryException) => ({
      disabled: record.status === "closed",
    }),
  };

  const columns: ColumnsType<InventoryException> = [
    {
      title: "商品名称",
      dataIndex: "productName",
      key: "productName",
      render: (text, record) => (
        <div>
          <div className="font-medium">{text}</div>
          <div className="text-gray-500 text-sm">SKU: {record.sku}</div>
        </div>
      ),
    },
    {
      title: "异常类型",
      dataIndex: "exceptionType",
      key: "exceptionType",
      width: 120,
      render: (type) => {
        const config = exceptionTypeMap[type] || { label: type, color: "default" };
        return <Tag color={config.color}>{config.label}</Tag>;
      },
      filters: Object.entries(exceptionTypeMap).map(([value, { label }]) => ({
        text: label,
        value,
      })),
    },
    {
      title: "状态",
      dataIndex: "status",
      key: "status",
      width: 100,
      render: (status) => {
        const config = statusMap[status] || { label: status, color: "default" };
        return <Tag color={config.color}>{config.label}</Tag>;
      },
      filters: Object.entries(statusMap).map(([value, { label }]) => ({
        text: label,
        value,
      })),
    },
    {
      title: "数量",
      dataIndex: "quantity",
      key: "quantity",
      width: 100,
      align: "right",
    },
    {
      title: "仓库",
      dataIndex: "warehouse",
      key: "warehouse",
      width: 120,
    },
    {
      title: "责任人",
      dataIndex: "assignee",
      key: "assignee",
      width: 100,
      render: (assignee) => assignee || "-",
    },
    {
      title: "上报时间",
      dataIndex: "reportedAt",
      key: "reportedAt",
      width: 180,
      render: (time) => new Date(time).toLocaleString("zh-CN"),
    },
  ];

  const selectedCount = selectedIds.size;
  const currentPageIdArray = Array.from(currentPageIds);
  const allCurrentPageSelected =
    currentPageIdArray.length > 0 && currentPageIdArray.every((id) => selectedIds.has(id));
  const someCurrentPageSelected =
    currentPageIdArray.some((id) => selectedIds.has(id)) && !allCurrentPageSelected;

  return (
    <div className="p-6">
      {contextHolder}

      <Card className="mb-4">
        <Form layout="inline" className="flex flex-wrap gap-4">
          <Form.Item label="关键词">
            <Input
              placeholder="商品名称/SKU"
              prefix={<Search size={16} />}
              value={filters.keyword || ""}
              onChange={(e) => setFilter("keyword", e.target.value)}
              style={{ width: 200 }}
            />
          </Form.Item>
          <Form.Item label="状态">
            <Select
              placeholder="全部状态"
              allowClear
              value={filters.status || undefined}
              onChange={(value) => setFilter("status", value)}
              style={{ width: 150 }}
              options={Object.entries(statusMap).map(([value, { label }]) => ({
                label,
                value,
              }))}
            />
          </Form.Item>
          <Form.Item label="异常类型">
            <Select
              placeholder="全部类型"
              allowClear
              value={filters.exceptionType || undefined}
              onChange={(value) => setFilter("exceptionType", value)}
              style={{ width: 150 }}
              options={Object.entries(exceptionTypeMap).map(([value, { label }]) => ({
                label,
                value,
              }))}
            />
          </Form.Item>
          <Form.Item label="仓库">
            <Input
              placeholder="仓库名称"
              value={filters.warehouse || ""}
              onChange={(e) => setFilter("warehouse", e.target.value)}
              style={{ width: 150 }}
            />
          </Form.Item>
          <Form.Item>
            <Space>
              <Button type="primary" icon={<Search size={16} />} onClick={handleSearch}>
                搜索
              </Button>
              <Button icon={<RefreshCw size={16} />} onClick={handleReset}>
                重置
              </Button>
            </Space>
          </Form.Item>
        </Form>
      </Card>

      <Card>
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            {selectedCount > 0 && (
              <div className="flex items-center gap-3">
                <span className="text-gray-600">
                  已选择 <strong className="text-blue-600">{selectedCount}</strong> 项
                </span>
                <Button
                  type="primary"
                  danger
                  icon={<XCircle size={16} />}
                  disabled={!permissions.canBatchClose}
                  onClick={() => setIsBatchCloseModalOpen(true)}
                >
                  批量关闭
                </Button>
                <Button
                  icon={<User size={16} />}
                  disabled={!permissions.canBatchAssign}
                  onClick={() => setIsBatchAssignModalOpen(true)}
                >
                  分派责任人
                </Button>
                <Button icon={<Trash2 size={16} />} onClick={clearSelection}>
                  清空选择
                </Button>
              </div>
            )}
            {selectedCount === 0 && (
              <Button
                icon={<FileSpreadsheet size={16} />}
                disabled={!permissions.canExportAudit}
                onClick={() => setIsExportModalOpen(true)}
              >
                导出审计
              </Button>
            )}
          </div>
          <Button icon={<RefreshCw size={16} />} onClick={() => refetch()}>
            刷新
          </Button>
        </div>

        <Spin spinning={isLoading}>
          {!isLoading && !isError && data?.data?.list.length === 0 ? (
            <EmptyState label="暂无库存异常记录" />
          ) : (
            <Table
              rowKey="id"
              columns={columns}
              dataSource={data?.data?.list || []}
              rowSelection={rowSelection}
              pagination={{
                current: filters.page || 1,
                pageSize: filters.pageSize || 10,
                total: data?.data?.total || 0,
                showSizeChanger: true,
                showQuickJumper: true,
                showTotal: (total) => `共 ${total} 条记录`,
              }}
              onChange={handleTableChange}
              scroll={{ x: 1000 }}
            />
          )}
        </Spin>
      </Card>

      <Modal
        title="批量关闭异常记录"
        open={isBatchCloseModalOpen}
        onOk={handleBatchClose}
        onCancel={() => setIsBatchCloseModalOpen(false)}
        confirmLoading={batchCloseMutation.isPending}
        okText="确认关闭"
        cancelText="取消"
      >
        <Form form={form} layout="vertical">
          <div className="mb-4 p-3 bg-yellow-50 rounded-md">
            <p className="text-yellow-800">
              您即将关闭 <strong>{selectedCount}</strong> 条异常记录
            </p>
          </div>
          <Form.Item
            name="reason"
            label="关闭原因"
            rules={[{ required: true, message: "请输入关闭原因" }]}
          >
            <TextArea rows={4} placeholder="请输入关闭原因..." />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        title="批量分派责任人"
        open={isBatchAssignModalOpen}
        onOk={handleBatchAssign}
        onCancel={() => setIsBatchAssignModalOpen(false)}
        confirmLoading={batchAssignMutation.isPending}
        okText="确认分派"
        cancelText="取消"
      >
        <Form form={assignForm} layout="vertical">
          <div className="mb-4 p-3 bg-blue-50 rounded-md">
            <p className="text-blue-800">
              您即将分派 <strong>{selectedCount}</strong> 条异常记录
            </p>
          </div>
          <Form.Item
            name="assigneeId"
            label="选择责任人"
            rules={[{ required: true, message: "请选择责任人" }]}
          >
            <Select
              placeholder="请选择责任人"
              options={usersData?.data?.map((user) => ({
                label: `${user.name} (${user.department})`,
                value: user.id,
              }))}
            />
          </Form.Item>
          <Form.Item name="comment" label="备注说明">
            <TextArea rows={3} placeholder="请输入备注说明（可选）..." />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        title="导出审计记录"
        open={isExportModalOpen}
        onOk={handleExport}
        onCancel={() => setIsExportModalOpen(false)}
        confirmLoading={exportMutation.isPending}
        okText="确认导出"
        cancelText="取消"
      >
        <Form form={exportForm} layout="vertical" initialValues={{ scope: "all", format: "excel" }}>
          <Form.Item name="scope" label="导出范围">
            <Select
              options={[
                { label: "当前筛选条件下的所有记录", value: "all" },
                { label: "已选择的记录", value: "selected", disabled: selectedCount === 0 },
              ]}
            />
          </Form.Item>
          <Form.Item name="format" label="导出格式">
            <Select
              options={[
                { label: "Excel (.xlsx)", value: "excel" },
                { label: "CSV (.csv)", value: "csv" },
              ]}
            />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
}