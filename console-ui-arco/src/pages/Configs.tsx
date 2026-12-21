/*
 * Copyright 1999-2026 Alibaba Group Holding Ltd.
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *      http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button, Card, Checkbox, Dropdown, Drawer, Form, Grid, Input, Message, Modal, Select, Space, Spin, Table, Tag, Tooltip, Typography } from '@arco-design/web-react';
import { IconDownload, IconPlus, IconRefresh, IconSearch, IconUpload } from '@arco-design/web-react/icon';
import { Menu } from '@arco-design/web-react';
import { api } from '../api';
import { useConsole } from '../context';
import { useResource } from '../useResource';
import RequestError from '../RequestError';
import { showError } from '../utils';
import type { Config, ConfigTarget } from '../types';

const Editor = lazy(() => import('../Editor'));
const formats = ['yaml', 'properties', 'json', 'xml', 'text', 'html', 'toml'];

export default function Configs() {
  const { namespace, dark, reloadNamespaces, setNamespaceLocked } = useConsole();
  const navigate = useNavigate();
  const [filter] = Form.useForm();
  const [form] = Form.useForm();
  const [query, setQuery] = useState({ dataId: '', groupName: '', appName: '' });
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [pagination, setPagination] = useState({ current: 1, pageSize: 10 });
  const { current: pageNo, pageSize } = pagination;
  const [editing, setEditing] = useState<{ target: ConfigTarget; value: Config; fresh: boolean } | null>(null);
  const [content, setContent] = useState('');
  const [format, setFormat] = useState('yaml');
  const [saving, setSaving] = useState(false);
  const [opening, setOpening] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [importBusy, setImportBusy] = useState(false);
  const [importFile, setImportFile] = useState<File | null>(null);
  const [importForm] = Form.useForm();
  const fileInput = useRef<HTMLInputElement>(null);
  const load = useCallback((signal: AbortSignal) => api.configs({
    ...query,
    dataId: query.dataId ? `*${query.dataId}*` : '',
    groupName: query.groupName ? `*${query.groupName}*` : '',
    namespaceId: namespace, pageNo, pageSize, search: 'blur', appName: query.appName,
  }, signal), [namespace, query, pageNo, pageSize]);
  const resource = useResource(load);
  useEffect(() => {
    setNamespaceLocked(!!editing);
    return () => setNamespaceLocked(false);
  }, [editing, setNamespaceLocked]);

  async function open(row?: Config) {
    setOpening(true);
    try {
      const target = { namespaceId: namespace, dataId: row?.dataId || '', groupName: row?.groupName || 'DEFAULT_GROUP' };
      const value: Config = row ? await api.config(target) : { ...target, content: '', type: 'yaml', appName: '', desc: '' };
      form.setFieldsValue(value);
      setContent(value.content);
      setFormat(value.type || 'text');
      setEditing({ target, value, fresh: !row });
    } catch (error) { showError(error); }
    finally { setOpening(false); }
  }
  async function refreshConfigCache() {
    Modal.confirm({ title: '刷新服务端配置缓存？', content: '将从数据库重新加载配置缓存，可能占用少量服务资源。', okText: '确认刷新', cancelText: '取消', onOk: async () => {
      try { await api.refreshConfigCache(); Message.success('服务端配置缓存刷新成功'); resource.reload(); }
      catch (error) { showError(error); throw error; }
    } });
  }

  async function exportConfigs(mode: 'filtered' | 'selected' | 'all') {
    if (mode === 'selected' && selectedIds.size === 0) { Message.warning('请选择要导出的配置'); return; }
    try {
      const params = mode === 'selected'
        ? { namespaceId: namespace, ids: Array.from(selectedIds).join(',') }
        : mode === 'all'
          ? { namespaceId: namespace, dataId: '', groupName: '', appName: '', ids: '' }
          : { namespaceId: namespace, dataId: query.dataId, groupName: query.groupName, appName: query.appName, ids: '' };
      const blob = await api.exportConfigs(params);
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url; link.download = `configs-${namespace || 'public'}.zip`; link.click();
      URL.revokeObjectURL(url);
      Message.success('配置导出成功');
    } catch (error) { showError(error); }
  }

  async function importConfig(values: { groupName: string; overwrite?: boolean }) {
    if (!importFile) { Message.warning('请选择配置文件'); return; }
    setImportBusy(true);
    try {
      const dataId = importFile.name;
      const target = { namespaceId: namespace, dataId, groupName: values.groupName.trim() || 'DEFAULT_GROUP' };
      if (!values.overwrite) {
        try {
          await api.config(target);
          throw new Error('同名配置已存在，请勾选覆盖后再导入');
        } catch (error) {
          if (!(error instanceof Error && 'status' in error && error.status === 404)) throw error;
        }
      }
      const content = await importFile.text();
      const extension = importFile.name.split('.').pop()?.toLowerCase() || '';
      const type = formats.includes(extension) ? extension : 'text';
      await api.publish(target, { ...target, content, type, appName: '', desc: '' });
      Message.success(`配置 ${dataId} 导入成功`);
      setImportOpen(false); setImportFile(null); importForm.resetFields(); resource.reload(); await reloadNamespaces();
    } catch (error) { showError(error); }
    finally { setImportBusy(false); }
  }

  function close() {
    const dirty = editing && (content !== editing.value.content || format !== editing.value.type || form.getTouchedFields().length > 0);
    if (dirty) Modal.confirm({ title: '放弃未发布的修改？', content: '关闭后，本次编辑内容将不会保存。',
      okText: '放弃修改', cancelText: '继续编辑', onOk: () => setEditing(null) });
    else setEditing(null);
  }
  async function publish() {
    if (!editing) return;
    let values: Config;
    try { values = await form.validate(); } catch { return; }
    if (!content.trim()) { Message.warning('请输入配置内容'); return; }
    const target = { ...editing.target, dataId: values.dataId.trim(), groupName: values.groupName.trim() };
    Modal.confirm({ title: editing.fresh ? '确认发布新配置？' : '确认发布配置修改？',
      content: <div><p>命名空间：{target.namespaceId || 'public'}</p><p>Data ID：{target.dataId}</p><p>Group：{target.groupName}</p></div>,
      okText: '确认发布', onOk: async () => {
        setSaving(true);
        try {
          if (await api.publish(target, { ...editing.value, ...values, content, type: format }) !== true) throw new Error('配置未成功发布');
          Message.success('配置发布成功'); setEditing(null); resource.reload(); await reloadNamespaces();
        } catch (error) { showError(error); throw error; }
        finally { setSaving(false); }
      } });
  }
  function remove(row: Config) {
    Modal.confirm({ title: '确认删除配置？', content: `${row.dataId} / ${row.groupName}，删除后可在历史版本中查看记录。`,
      okButtonProps: { status: 'danger' }, okText: '删除', onOk: async () => {
        try {
          if (await api.deleteConfig({ namespaceId: namespace, dataId: row.dataId, groupName: row.groupName }) !== true) throw new Error('配置未成功删除');
          Message.success('配置已删除'); resource.reload(); await reloadNamespaces();
        } catch (error) { showError(error); throw error; }
      } });
  }
  return <div className="page-stack">
    <div className="page-heading" style={{ justifyContent: 'flex-end' }}><Tag>Namespace · {namespace || 'public'}</Tag></div>
    <Card bordered={false}><Form id="config-filter" form={filter} layout="inline" className="filter-form" onSubmit={(values) => { setPagination({ ...pagination, current: 1 }); setQuery({ dataId: values.dataId || '', groupName: values.groupName || '', appName: values.appName || '' });
        setSelectedIds(new Set()); }}>
      <Form.Item label="Data ID" field="dataId"><Input allowClear placeholder="搜索 Data ID" style={{ width: 250 }} /></Form.Item>
      <Form.Item label="Group" field="groupName"><Input allowClear placeholder="搜索 Group" style={{ width: 220 }} /></Form.Item>
      <Form.Item label="应用名" field="appName"><Input allowClear placeholder="搜索应用名" style={{ width: 220 }} /></Form.Item>
      <Space><Button type="primary" htmlType="submit" icon={<IconSearch />}>查询</Button><Button onClick={() => { filter.resetFields(); setQuery({ dataId: '', groupName: '', appName: '' }); setSelectedIds(new Set()); setPagination({ ...pagination, current: 1 }); }}>重置</Button></Space>
    </Form></Card>
    <Card bordered={false}>
      <div className="table-toolbar"><Space><Button type="primary" icon={<IconPlus />} loading={opening} onClick={() => open()}>新建配置</Button>
        <Typography.Text type="secondary">共 {resource.data?.totalCount ?? '—'} 项配置</Typography.Text></Space>
        <Space><input ref={fileInput} type="file" hidden accept=".yaml,.yml,.json,.properties,.xml,.html,.toml,.txt" onChange={(event) => {
          setImportFile(event.target.files?.[0] || null); event.currentTarget.value = '';
        }} /><Button icon={<IconUpload />} onClick={() => { importForm.resetFields(); setImportFile(null); setImportOpen(true); }}>导入配置</Button>
          <Dropdown droplist={<Menu onClickMenuItem={(key) => exportConfigs(key as 'filtered' | 'selected' | 'all')}>
            <Menu.Item key="filtered">导出筛选结果</Menu.Item>
            <Menu.Item key="selected">导出选中内容</Menu.Item>
            <Menu.Item key="all">导出全部配置</Menu.Item>
          </Menu>} position="br"><Button icon={<IconDownload />}>导出配置</Button></Dropdown>
          <Button icon={<IconRefresh />} loading={resource.loading} onClick={resource.reload}>刷新</Button>
          <Button onClick={refreshConfigCache}>刷新服务端缓存</Button></Space></div>
      <RequestError error={resource.error} retry={resource.reload} />
      <Table tableLayoutFixed rowKey={(row) => row.id || row.groupName + '/' + row.dataId} rowSelection={{ selectedRowKeys: Array.from(selectedIds), onChange: (keys) => setSelectedIds(new Set(keys.map(String))) }} loading={resource.loading || opening} data={resource.data?.pageItems || []}
        scroll={{ x: 850 }} pagination={{ ...pagination, total: resource.data?.totalCount || 0, showTotal: true, sizeCanChange: true }}
        onChange={(page) => setPagination({ current: page.current || 1, pageSize: page.pageSize || 10 })}
        columns={[{ title: 'Data ID', dataIndex: 'dataId', width: 270, render: (value, row) => <Tooltip content={<span aria-hidden="true">{value}</span>} trigger={['hover', 'focus']}><Button className="config-data-id" type="text" onClick={() => open(row)}>{value}</Button></Tooltip> },
          { title: 'Group', dataIndex: 'groupName', width: 180, ellipsis: true }, { title: '配置格式', dataIndex: 'type', width: 100, render: (value) => <Tag color="arcoblue">{String(value || 'text').toUpperCase()}</Tag> },
          { title: '归属应用', dataIndex: 'appName', ellipsis: true, render: (value) => value || '—' },
          { title: '操作', width: 190, render: (_, row) => <Space size={0}><Button type="text" size="small" onClick={() => open(row)}>编辑</Button>
            <Button type="text" size="small" onClick={() => navigate(`/history?${new URLSearchParams({ dataId: row.dataId, groupName: row.groupName })}`)}>历史</Button>
            <Button type="text" size="small" status="danger" onClick={() => remove(row)}>删除</Button></Space> }]} />
    </Card>
    <Modal title="导入配置文件" visible={importOpen} confirmLoading={importBusy} onCancel={() => !importBusy && setImportOpen(false)}
      onOk={() => importForm.submit()}>
      <Form form={importForm} layout="vertical" onSubmit={importConfig} initialValues={{ groupName: 'DEFAULT_GROUP', overwrite: false }}>
        <Form.Item label="配置文件" required>
          <Space direction="vertical" style={{ width: '100%' }}>
            <Button icon={<IconUpload />} onClick={() => fileInput.current?.click()}>选择 UTF-8 配置文件</Button>
            <Typography.Text type="secondary">{importFile ? `${importFile.name}（${importFile.size} 字节）` : '支持 YAML、JSON、Properties、XML、HTML、TOML 和文本文件；Data ID 使用文件名'}</Typography.Text>
          </Space>
        </Form.Item>
        <Form.Item field="groupName" label="Group" rules={[{ required: true, message: '请输入 Group' }]}><Input /></Form.Item>
        <Form.Item field="overwrite" triggerPropName="checked"><Checkbox>覆盖同名配置</Checkbox></Form.Item>
      </Form>
    </Modal>
    <Drawer title={editing?.fresh ? '新建配置' : '编辑配置'} visible={!!editing} width="min(900px, 100vw)" unmountOnExit
      onCancel={close} maskClosable={false} footer={<Space><Button onClick={close}>取消</Button><Button type="primary" loading={saving} onClick={publish}>发布配置</Button></Space>}>
      <Form id="config-editor" form={form} layout="vertical">
        <Grid.Row gutter={16}><Grid.Col span={12}><Form.Item field="dataId" label="Data ID" rules={[{ required: true, match: /\S/, message: '请输入 Data ID' }]}>
          <Input disabled={!editing?.fresh} placeholder="例如 application.yaml" /></Form.Item></Grid.Col>
        <Grid.Col span={12}><Form.Item field="groupName" label="Group" rules={[{ required: true, match: /\S/, message: '请输入 Group' }]}><Input disabled={!editing?.fresh} /></Form.Item></Grid.Col></Grid.Row>
        <Grid.Row gutter={16}><Grid.Col span={12}><Form.Item label="配置格式"><Select value={format} onChange={setFormat} options={formats.map((value) => ({ value, label: value.toUpperCase() }))} /></Form.Item></Grid.Col>
          <Grid.Col span={12}><Form.Item field="appName" label="归属应用"><Input allowClear placeholder="可选" /></Form.Item></Grid.Col></Grid.Row>
        <Form.Item field="desc" label="描述"><Input allowClear placeholder="配置用途说明" /></Form.Item>
        <Form.Item label="配置内容" required><Suspense fallback={<Spin />}><Editor value={content} onChange={setContent} type={format} dark={dark}
          height="clamp(160px, calc(100dvh - 420px), 380px)" /></Suspense></Form.Item>
      </Form>
    </Drawer>
  </div>;
}
