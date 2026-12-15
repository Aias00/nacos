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

package com.alibaba.nacos.persistence.datasource;

import com.alibaba.nacos.api.exception.runtime.NacosRuntimeException;
import com.alibaba.nacos.persistence.H2TestUtils;
import com.alibaba.nacos.persistence.configuration.DatasourceConfiguration;
import com.alibaba.nacos.persistence.constants.PersistenceConstant;
import com.alibaba.nacos.sys.env.EnvUtil;
import com.zaxxer.hikari.HikariDataSource;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.mock.env.MockEnvironment;

import java.nio.file.Path;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

class LocalDataSourceDefaultAdminTest {
    
    private static final String ENABLED = "nacos.core.auth.default-admin.enabled";
    
    private static final String AUTH_SCHEMA = "CREATE TABLE IF NOT EXISTS users ("
        + "username VARCHAR(50) PRIMARY KEY, password VARCHAR(500) NOT NULL, enabled BOOLEAN NOT NULL);"
        + "CREATE TABLE IF NOT EXISTS roles (username VARCHAR(50) NOT NULL, role VARCHAR(50) NOT NULL,"
        + " UNIQUE (username, role));"
        + "CREATE TABLE IF NOT EXISTS permissions (role VARCHAR(50), resource VARCHAR(255), action VARCHAR(8));";
    
    @TempDir
    Path tempDir;
    
    private MockEnvironment environment;
    
    private LocalDataSourceServiceImpl service;
    
    @BeforeEach
    void setUp() throws Exception {
        EnvUtil.setNacosHomePath(tempDir.toString());
        environment = new MockEnvironment();
        environment.setProperty(PersistenceConstant.DATASOURCE_DIALECT_TYPE_PROPERTY,
            PersistenceConstant.H2);
        EnvUtil.setEnvironment(environment);
        EnvUtil.setIsStandalone(true);
        DatasourceConfiguration.setUseExternalDb(false);
        DatasourceConfiguration.setEmbeddedStorage(true);
        H2TestUtils.writeSchema(tempDir, AUTH_SCHEMA);
    }
    
    @AfterEach
    void tearDown() {
        close();
        EnvUtil.setEnvironment(null);
    }
    
    @Test
    void enabledFreshSchemaContainsEncryptedAdminAndRole() throws Exception {
        environment.setProperty(ENABLED, "true");
        start();
        
        String hash = service.getJdbcTemplate().queryForObject(
            "SELECT password FROM users WHERE username = 'nacos'", String.class);
        assertTrue(hash != null && hash.matches("\\$2[aby]\\$[0-9]{2}\\$.{53}"));
        assertEquals(Boolean.TRUE, service.getJdbcTemplate().queryForObject(
            "SELECT enabled FROM users WHERE username = 'nacos'", Boolean.class));
        assertEquals("ROLE_ADMIN", service.getJdbcTemplate().queryForObject(
            "SELECT role FROM roles WHERE username = 'nacos'", String.class));
        assertEquals(0, count("permissions"));
    }
    
    @Test
    void legacyCustomAuthSelectionDoesNotSeedAdmin() throws Exception {
        environment.setProperty(ENABLED, "true");
        environment.setProperty("nacos.core.auth.system.type", "ldap");
        start();
        assertEquals(0, count("users"));
        assertEquals(0, count("roles"));
    }
    
    @Test
    void unsetFlagDoesNotSeedAdmin() throws Exception {
        start();
        assertEquals(0, count("users"));
        assertEquals(0, count("roles"));
    }
    
    @Test
    void disabledFlagPreservesExplicitInitializationPath() throws Exception {
        environment.setProperty(ENABLED, "false");
        start();
        assertEquals(0, count("users"));
        assertEquals(0, count("roles"));
    }
    
    @Test
    void customAuthPluginDoesNotSeedLocalAdmin() throws Exception {
        environment.setProperty(ENABLED, "true");
        environment.setProperty("nacos.plugin.auth.type", "oidc");
        start();
        assertEquals(0, count("users"));
        assertEquals(0, count("roles"));
    }
    
    @Test
    void restartPreservesChangedPasswordAndRemovedAdminRole() throws Exception {
        environment.setProperty(ENABLED, "true");
        start();
        service.getJdbcTemplate().update(
            "UPDATE users SET password = ? WHERE username = 'nacos'", "changed-hash");
        service.getJdbcTemplate().update("DELETE FROM roles");
        close();
        start();
        
        assertEquals("changed-hash", service.getJdbcTemplate().queryForObject(
            "SELECT password FROM users WHERE username = 'nacos'", String.class));
        assertEquals(0, count("roles"));
    }
    
    @Test
    void existingNonAdminAuthDataPreventsDefaultUserCreation() throws Exception {
        start();
        service.getJdbcTemplate().update(
            "INSERT INTO users (username, password, enabled) VALUES (?, ?, ?)",
            "operator", "existing-hash", true);
        service.getJdbcTemplate().update(
            "INSERT INTO roles (username, role) VALUES (?, ?)", "operator", "ROLE_VIEWER");
        close();
        environment.setProperty(ENABLED, "true");
        start();
        
        assertEquals(1, count("users"));
        assertEquals("operator", service.getJdbcTemplate().queryForObject(
            "SELECT username FROM users", String.class));
        assertEquals("ROLE_VIEWER", service.getJdbcTemplate().queryForObject(
            "SELECT role FROM roles", String.class));
    }
    
    @Test
    void existingPermissionPreventsDefaultUserCreation() throws Exception {
        start();
        service.getJdbcTemplate().update(
            "INSERT INTO permissions (role, resource, action) VALUES (?, ?, ?)",
            "ROLE_VIEWER", "public:*:*", "r");
        close();
        environment.setProperty(ENABLED, "true");
        start();
        
        assertEquals(0, count("users"));
        assertEquals(0, count("roles"));
        assertEquals(1, count("permissions"));
    }
    
    @Test
    void failedSeedClosesPoolWithoutPublishingDatasource() throws Exception {
        environment.setProperty(ENABLED, "true");
        H2TestUtils.writeSchema(tempDir,
            "CREATE TABLE IF NOT EXISTS probe (id INTEGER PRIMARY KEY);");
        service = new LocalDataSourceServiceImpl();
        
        assertThrows(NacosRuntimeException.class, () -> service.init());
        assertNull(service.getJdbcTemplate());
        assertEquals(1, H2TestUtils.countOpenSessions(tempDir));
    }
    
    private void start() throws Exception {
        service = new LocalDataSourceServiceImpl();
        service.init();
    }
    
    private int count(String table) {
        return service.getJdbcTemplate().queryForObject("SELECT count(*) FROM " + table,
            Integer.class);
    }
    
    private void close() {
        if (service != null && service.getJdbcTemplate() != null
            && service.getDatasource() != null) {
            ((HikariDataSource) service.getDatasource()).close();
        }
        service = null;
    }
}
