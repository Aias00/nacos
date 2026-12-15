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

import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;

/**
 * Seeds the distribution's initial administrator only into empty authentication tables.
 *
 * <p>Callers serialize schema initialization and provide an auto-commit connection.
 * No existing user, role, permission or password is updated.
 */
public final class DefaultAdminSeed {
    
    private static final String PASSWORD_HASH =
        "$2a$10$sV7nyRYcu1fLRpULTfEJweHi/Trim.EEEMgnwWVHrELkKkCHFVvsO";
    
    private DefaultAdminSeed() {
    }
    
    /**
     * Atomically creates the initial administrator if all authentication tables are empty.
     *
     * @param connection connection to the selected database/schema, with auto-commit enabled
     * @return whether the initial user and administrator role were inserted
     * @throws SQLException if initialization or transaction management fails
     */
    public static boolean seed(Connection connection) throws SQLException {
        if (!connection.getAutoCommit()) {
            throw new SQLException(
                "Default administrator seeding requires an auto-commit connection");
        }
        connection.setAutoCommit(false);
        boolean transactionFinished = false;
        try {
            if (hasRows(connection, "users") || hasRows(connection, "roles")
                || hasRows(connection, "permissions")) {
                connection.rollback();
                transactionFinished = true;
                return false;
            }
            try (PreparedStatement user = connection.prepareStatement(
                "INSERT INTO users (username,password,enabled) VALUES (?,?,?)");
                PreparedStatement role = connection.prepareStatement(
                    "INSERT INTO roles (username,role) VALUES (?,?)")) {
                user.setString(1, "nacos");
                user.setString(2, PASSWORD_HASH);
                user.setBoolean(3, true);
                user.executeUpdate();
                role.setString(1, "nacos");
                role.setString(2, "ROLE_ADMIN");
                role.executeUpdate();
            }
            connection.commit();
            transactionFinished = true;
            return true;
        } catch (SQLException error) {
            try {
                connection.rollback();
                transactionFinished = true;
            } catch (SQLException rollbackError) {
                error.addSuppressed(rollbackError);
            }
            throw error;
        } finally {
            if (transactionFinished) {
                connection.setAutoCommit(true);
            }
        }
    }
    
    private static boolean hasRows(Connection connection, String table) throws SQLException {
        try (Statement query = connection.createStatement()) {
            query.setMaxRows(1);
            query.setQueryTimeout(30);
            try (ResultSet rows = query.executeQuery("SELECT * FROM " + table)) {
                return rows.next();
            }
        }
    }
}
