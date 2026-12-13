
const { getLogger } = require("../logger");
const { getPinoLogger } = require("../logger-pino");

class ErrorHandler extends Error {
  constructor(statusCode, message) {
    super();
    this.statusCode = statusCode;
    this.message = message;
  }
}

const handleError = (err, res, loggerPino) => {
  const { message, stack } = err;

  // const logger = require('../helpers/logger');

  // logger.error(`Message: ${message}`);
  // logger.error(`StackTrace: ${stack || ''}`)
  // const loggerPino = getPinoLogger();
  const logger = getLogger();

  const error = { ...err, stack_trace: stack || 'no-stack-trace-details' }

  loggerPino.error(error);
  // loggerPino.error(stack);
  logger.error(error);
  // logger.error(message);
  // logger.error(`StackTrace: ${( JSON.stringify(err, ['stack'], 4) || {} )}`);

  res.status(500).json({ error: message });

};

module.exports = {
  ErrorHandler,
  handleError
}