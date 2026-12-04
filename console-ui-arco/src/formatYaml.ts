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
// Load the browser formatter only when a YAML document is formatted.
export async function formatYaml(source: string): Promise<string> {
  const [prettier, yaml] = await Promise.all([
    import('prettier/standalone'), import('prettier/plugins/yaml'),
  ]);
  return prettier.format(source, { parser: 'yaml', plugins: [yaml.default],
    tabWidth: 2, proseWrap: 'preserve', endOfLine: 'auto' });
}
