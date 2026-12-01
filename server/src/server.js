import app from './app.js';
import pool from './db/pool.js';
import { config } from './config.js';
import { logger } from './logger.js';
import { monitoring } from './monitoring.js';

const FLUSH_TIMEOUT_MS = 2000;

if (monitoring.init(config.sentry)) {
    logger.info({ environment: config.sentry.environment }, 'error tracking enabled');
}

const server = app.listen(config.port, () => {
    logger.info({ port: config.port, env: config.nodeEnv }, 'server listening');
});

let shuttingDown = false;

function shutdown(signal) {
    if (shuttingDown){
        return;
    }

    shuttingDown = true;

    logger.info({ signal }, 'shutting down');

    const forceExit = setTimeout(() => {
        logger.error('shutdown timed out; forcing exit');
        process.exit(1);
    }, 10_000);
    forceExit.unref();

    server.close(async () => {
        await pool.end();
        await monitoring.flush(FLUSH_TIMEOUT_MS);
        logger.info('closed cleanly');
        process.exit(0);
    });
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

// Report the crash, give the report a moment to leave the process, then exit.
async function reportAndExit(err) {
    try {
        monitoring.captureError(err instanceof Error ? err : new Error(String(err)));
        await monitoring.flush(FLUSH_TIMEOUT_MS);
    } finally {
        process.exit(1);
    }
}

process.on('unhandledRejection', (reason) => {
    logger.fatal({ err: reason }, 'unhandled promise rejection');
    reportAndExit(reason);
});

process.on('uncaughtException', (err)=> {
    logger.fatal({ err }, 'uncaught exception');
    reportAndExit(err);
});