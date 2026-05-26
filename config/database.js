// config/database.js - MS SQL Database Configuration
const sql = require('mssql');
require('dotenv').config();

// Database configuration
// Update these settings with your SQL Server credentials
const config = {
     user: process.env.DB_USER,
     password: process.env.DB_PASSWORD,
     server: process.env.DB_HOST, // Default SQL Express instance
     database: process.env.DB_NAME,
     port: parseInt(process.env.DB_PORT),
    options: {
        encrypt: false, // Set to true if using Azure
        trustServerCertificate: true, // Trust self-signed certificates
        enableArithAbort: true
    },
    pool: {
        max: 10,
        min: 0,
        idleTimeoutMillis: 30000
    }
};

// Alternative configuration for Windows Authentication
// Uncomment and use this if you want to use Windows Authentication
/*
const config = {
    server: 'localhost',
    database: 'InventoryDB',
    options: {
        encrypt: false,
        trustServerCertificate: true,
        enableArithAbort: true,
        trustedConnection: true // Use Windows Authentication
    },
    pool: {
        max: 10,
        min: 0,
        idleTimeoutMillis: 30000
    }
};
*/

// Create connection pool
const poolPromise = new sql.ConnectionPool(config)
    .connect()
    .then(pool => {
        console.log('Connected to MS SQL Server');
        return pool;
    })
    .catch(err => {
        console.error('Database Connection Failed:', err);
        console.error('Please check:');
        console.error('1. SQL Server is running');
        console.error('2. Database credentials are correct');
        console.error('3. InventoryDB database exists');
        process.exit(1);
    });

module.exports = {
    sql,
    poolPromise
};