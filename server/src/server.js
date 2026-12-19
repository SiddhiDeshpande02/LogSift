import { EnvValidationError, getConfig } from './config/env.js';

const SHUTDOWN_TIMEOUT_MS = 10_000;

/**
 * Validate the environment before anything else is imported. The logger and app read the
 * config when their modules load, so they are imported dynamically only after this passes.
 * On failure, print a clear list of bad variables (no stack trace) and exit with code 1.
 */
function loadConfigOrExit() {
  try {
    return getConfig();
  } catch (err) {
    if (!(err instanceof EnvValidationError)) throw err;
    process.stderr.write(`${err.message}\n\nSee .env.example for the expected variables.\n`);
    process.exit(1);
  }
}

/**
 * Stop background jobs, close the HTTP server and the database, then exit. A timer forces
 * exit if a connection refuses to close.
 */
function registerShutdown(server, logger, disconnectDb, stopJobs) {
  const shutdown = (signal) => {
    logger.info({ signal }, 'shutting down');
    setTimeout(() => process.exit(1), SHUTDOWN_TIMEOUT_MS).unref();
    stopJobs.forEach((stop) => stop());
    server.close(async () => {
      await disconnectDb();
      process.exit(0);
    });
  };
  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);
}

async function main() {
  const config = loadConfigOrExit();
  const { logger } = await import('./config/logger.js');
  const { connectDb, disconnectDb } = await import('./config/db.js');
  const { createApp } = await import('./app.js');
  const { startSpikeJob } = await import('./jobs/spikeJob.js');
  const { startMinerEviction } = await import('./modules/ingest/minerRegistry.js');

  try {
    await connectDb(config.mongoUri);
  } catch (err) {
    logger.fatal(
      { err: err.message },
      'could not connect to MongoDB; is it running? (npm run db:up)',
    );
    process.exit(1);
  }

  const server = createApp().listen(config.port, () => {
    logger.info({ port: config.port, env: config.nodeEnv }, 'LogSift API listening');
  });
  const stopJobs = [startSpikeJob({ logger }), startMinerEviction()];
  registerShutdown(server, logger, disconnectDb, stopJobs);
}

main();
