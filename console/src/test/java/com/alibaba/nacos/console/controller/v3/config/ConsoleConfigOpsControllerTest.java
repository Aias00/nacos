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

package com.alibaba.nacos.console.controller.v3.config;

import com.alibaba.nacos.console.proxy.config.ConfigProxy;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@ExtendWith(MockitoExtension.class)
class ConsoleConfigOpsControllerTest {
    
    @Mock
    private ConfigProxy configProxy;
    @Test
    void refreshLocalCacheDelegatesToConfigProxy() throws Exception {
        when(configProxy.updateLocalCacheFromStore())
            .thenReturn("Local cache updated from store successfully!");
        MockMvc mockMvc =
            MockMvcBuilders.standaloneSetup(new ConsoleConfigOpsController(configProxy)).build();
        mockMvc.perform(post("/v3/console/cs/ops/localCache")).andExpect(status().isOk());
        verify(configProxy).updateLocalCacheFromStore();
    }
}
