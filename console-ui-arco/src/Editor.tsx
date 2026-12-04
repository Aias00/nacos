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
import { useCallback, useEffect, useRef, useState } from 'react';
import { Button, Message, Space, Tooltip, Typography } from '@arco-design/web-react';
import { IconCode } from '@arco-design/web-react/icon';
import * as monaco from 'monaco-editor';
import { formatYaml } from './formatYaml';
import MonacoEditor, { loader, type Monaco } from '@monaco-editor/react';
import editorWorker from 'monaco-editor/esm/vs/editor/editor.worker?worker';
import jsonWorker from 'monaco-editor/esm/vs/language/json/json.worker?worker';
import htmlWorker from 'monaco-editor/esm/vs/language/html/html.worker?worker';

self.MonacoEnvironment = {
  getWorker: (_, label) => label === 'json' ? new jsonWorker()
    : ['html', 'handlebars', 'razor'].includes(label) ? new htmlWorker() : new editorWorker(),
};
loader.config({ monaco: monaco as unknown as Monaco });
const languages: Record<string, string> = { text: 'plaintext', yaml: 'yaml', json: 'json',
  xml: 'xml', html: 'html', properties: 'ini', toml: 'ini' };

export default function Editor({ value, onChange, type, dark = false, readOnly = false, height = 380 }: {
  value: string; onChange?: (value: string) => void; type: string;
  dark?: boolean; readOnly?: boolean; height?: number | string;
}) {
  const [editor, setEditor] = useState<monaco.editor.IStandaloneCodeEditor | null>(null);
  const [formatting, setFormatting] = useState(false);
  const inFlight = useRef(false);
  const supported = ['yaml', 'json', 'html'].includes(type);
  const formatContent = useCallback(async () => {
    const model = editor?.getModel();
    if (!editor || !model || readOnly || !supported || inFlight.current) return;
    inFlight.current = true;
    setFormatting(true);
    try {
      if (type === 'yaml') {
        const version = model.getVersionId();
        const language = model.getLanguageId();
        const formatted = await formatYaml(model.getValue());
        if (model.isDisposed() || editor.getModel() !== model) return;
        if (model.getVersionId() !== version || model.getLanguageId() !== language
          || editor.getOption(monaco.editor.EditorOption.readOnly)) {
          Message.warning('内容或配置格式已变化，请重新点击格式化');
          return;
        }
        if (formatted !== model.getValue()) {
          editor.pushUndoStop();
          editor.executeEdits('format-config', [{ range: model.getFullModelRange(), text: formatted }]);
          editor.pushUndoStop();
        }
        editor.focus();
        return;
      }
      if (type === 'json') JSON.parse(model.getValue());
      const action = editor.getAction('editor.action.formatDocument');
      if (!action?.isSupported()) throw new Error('格式化器尚未就绪，请稍后重试');
      await action.run();
      editor.focus();
    } catch (error) {
      if (model.isDisposed() || editor.getModel() !== model) return;
      Message.error(type === 'yaml' ? 'YAML 格式化失败，请检查语法后重试；原内容已保留'
        : error instanceof SyntaxError ? 'JSON 语法有误，请修正后再格式化'
        : error instanceof Error ? error.message : '格式化失败，原内容已保留');
    } finally { inFlight.current = false; setFormatting(false); }
  }, [editor, readOnly, supported, type]);
  useEffect(() => {
    if (!editor || readOnly || !supported) return;
    const action = editor.addAction({ id: 'cf.format-config', label: '格式化配置',
      keybindings: [monaco.KeyMod.Alt | monaco.KeyMod.Shift | monaco.KeyCode.KeyF],
      contextMenuGroupId: '1_modification', contextMenuOrder: 1.5, run: formatContent });
    return () => action.dispose();
  }, [editor, readOnly, supported, formatContent]);
  return <div className="editor-frame" style={{ height, display: 'flex', flexDirection: 'column' }}>
    {!readOnly && <Space style={{ justifyContent: 'space-between', padding: '4px 8px',
      borderBottom: '1px solid var(--color-border-2)', flexShrink: 0 }}>
      <Typography.Text type="secondary">{type.toUpperCase()} · {supported ? 'Alt/Option + Shift + F' : '暂不支持格式化'}</Typography.Text>
      <Tooltip content={supported ? '仅格式化当前内容，不会自动发布；可撤销' : '当前格式暂不支持自动格式化'}>
        <Button size="mini" icon={<IconCode />} disabled={!editor || !supported} loading={formatting}
          onClick={formatContent}>格式化</Button>
      </Tooltip>
    </Space>}
    <div style={{ flex: 1, minHeight: 0 }}><MonacoEditor height="100%" value={value}
      onMount={setEditor} language={languages[type] || 'plaintext'} theme={dark ? 'vs-dark' : 'vs'}
      onChange={(next) => onChange?.(next || '')} options={{ readOnly, minimap: { enabled: false },
        // Textarea input preserves keyboard/IME focus within Arco's accessible focus lock.
        editContext: false,
        scrollbar: { alwaysConsumeMouseWheel: false },
        fontSize: 13, scrollBeyondLastLine: false, automaticLayout: true, tabSize: 2,
        ariaLabel: readOnly ? '配置内容（只读）' : '配置内容编辑器' }} /></div>
  </div>;
}
