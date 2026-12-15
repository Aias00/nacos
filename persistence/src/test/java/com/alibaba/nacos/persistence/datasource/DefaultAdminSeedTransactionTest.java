/*
 * Copyright 1999-2023 Alibaba Group Holding Ltd.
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

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

class DefaultAdminSeedTransactionTest {
    
    @Test
    void roleFailureRollsBackUserAndRestoresConnection() throws Exception {
        try (Connection connection = database("REGULAR", true)) {
            assertThrows(SQLException.class, () -> DefaultAdminSeed.seed(connection));
            assertTrue(connection.getAutoCommit());
            assertEquals(0, count(connection, "users"));
            assertEquals(0, count(connection, "roles"));
        }
    }
    
    @Test
    void refusesToCommitCallerOwnedTransaction() throws Exception {
        try (Connection connection = database("REGULAR", false)) {
            connection.setAutoCommit(false);
            assertThrows(SQLException.class, () -> DefaultAdminSeed.seed(connection));
            assertFalse(connection.getAutoCommit());
            assertEquals(0, count(connection, "users"));
            connection.rollback();
        }
    }
    
    @ParameterizedTest
    @ValueSource(strings = {"MySQL", "PostgreSQL", "Oracle"})
    void seedsBooleanAndNumericEnabledColumnsInDialectModes(String mode) throws Exception {
        try (Connection connection = database(mode, false)) {
            assertTrue(DefaultAdminSeed.seed(connection));
            assertFalse(DefaultAdminSeed.seed(connection));
            assertEquals(1, count(connection, "users"));
            assertEquals(1, count(connection, "roles"));
            try (Statement statement = connection.createStatement();
                ResultSet rows =
                    statement.executeQuery("SELECT username,password,enabled FROM users")) {
                assertTrue(rows.next());
                assertEquals("nacos", rows.getString(1));
                assertTrue(rows.getString(2).matches("\\$2[aby]\\$10\\$.{53}"));
                assertTrue(rows.getBoolean(3));
            }
        }
    }
    
    private Connection database(String mode, boolean rejectRole) throws SQLException {
        Connection connection = DriverManager.getConnection("jdbc:h2:mem:seed_"
            + UUID.randomUUID().toString().replace("-", "") + ";MODE=" + mode);
        try (Statement statement = connection.createStatement()) {
            String enabledType = "PostgreSQL".equals(mode) ? "BOOLEAN" : "INTEGER";
            statement.execute(
                "CREATE TABLE users (username VARCHAR(50) PRIMARY KEY,password VARCHAR(500),enabled "
                    + enabledType + ")");
            statement.execute("CREATE TABLE roles (username VARCHAR(50),role VARCHAR(50)"
                + (rejectRole ? " CHECK (role <> 'ROLE_ADMIN')" : "") + ",UNIQUE(username,role))");
            statement.execute(
                "CREATE TABLE permissions (role VARCHAR(50),resource VARCHAR(500),action VARCHAR(8))");
        }
        return connection;
    }
    
    private int count(Connection connection, String table) throws SQLException {
        try (Statement query = connection.createStatement();
            ResultSet rows = query.executeQuery("SELECT COUNT(*) FROM " + table)) {
            rows.next();
            return rows.getInt(1);
        }
    }
}
