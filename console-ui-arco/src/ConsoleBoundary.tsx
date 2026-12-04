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
import { Component, type ReactNode } from 'react';
import { Button, Result, Space } from '@arco-design/web-react';
import { writeSession } from './session';

// Keep unexpected rendering failures recoverable instead of unmounting the entire console.
export default class ConsoleBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (this.state.failed) {
      return <Result status="error" title="页面加载失败" subTitle="请刷新页面重试；如果登录已失效，请重新登录。"
        extra={<Space><Button type="primary" onClick={() => window.location.reload()}>刷新页面</Button>
          <Button onClick={() => writeSession(null)}>重新登录</Button></Space>} />;
    }
    return this.props.children;
  }
}
