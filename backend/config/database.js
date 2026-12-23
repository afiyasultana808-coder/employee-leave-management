require('dotenv').config();

const mysql = require('mysql2/promise');

// A pool reuses MySQL connections instead of opening a new one per request.
const pool = mysql.createPool({
  host: process.env.DB_HOST || 'localhost',
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'employee_leave_roster',
  waitForConnections: true,
  connectionLimit: Number(process.env.DB_CONNECTION_LIMIT || 10),
  queueLimit: 0,
  charset: 'utf8mb4'
});

async function checkDatabaseConnection() {
  const [rows] = await pool.query('SELECT 1 AS connected');
  return Number(rows[0].connected) === 1;
}

module.exports = {
  pool,
  checkDatabaseConnection
};
