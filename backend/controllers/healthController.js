const { checkDatabaseConnection } = require('../config/database');

function getHealth(req, res) {
  res.status(200).json({
    status: 'ok',
    service: 'employee-leave-shift-backend'
  });
}

async function getDatabaseHealth(req, res, next) {
  try {
    await checkDatabaseConnection();
    res.status(200).json({
      status: 'ok',
      database: 'connected'
    });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  getHealth,
  getDatabaseHealth
};
