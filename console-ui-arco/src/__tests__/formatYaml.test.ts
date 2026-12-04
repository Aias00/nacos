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
import { describe, expect, it } from 'vitest';
import { formatYaml } from '../formatYaml';

describe('YAML configuration formatting', () => {
  it('normalizes indentation and spacing without changing key order', async () => {
    const result = await formatYaml('service:\n name:    demo\n enabled:   true\n');
    expect(result).toBe('service:\n  name: demo\n  enabled: true\n');
  });
  it('retains comments, anchors, aliases and large integer literals', async () => {
    const result = await formatYaml('# deployment settings\ndefaults: &defaults\n port: 8080 # service port\nprod: *defaults\nid: 9007199254740993\n');
    for (const text of ['# deployment settings', '# service port', '&defaults', '*defaults', '9007199254740993']) {
      expect(result).toContain(text);
    }
  });
  it('retains literal scalar content and document boundaries', async () => {
    const source = '---\nscript: |\n  echo "hello"\n  echo "  spaces"\n---\nname: second\n';
    const result = await formatYaml(source);
    expect(result).toContain('  echo "hello"\n  echo "  spaces"\n');
    expect(result.match(/^---$/gm)).toHaveLength(2);
    expect(await formatYaml(result)).toBe(result);
  });
  it('preserves CRLF line endings', async () => {
    expect(await formatYaml('value:   true\r\n')).toBe('value: true\r\n');
  });
  it.each(['key: [unterminated', 'key: "unterminated'])('rejects invalid YAML: %s', async (source) => {
    await expect(formatYaml(source)).rejects.toThrow();
  });
});
