import * as healthService from '../services/healthService.js';
import { monitoring } from '../monitoring.js';

// A monitor pings /api/health about once a minute, so one outage would otherwise
// send an event per ping. One event every 5 minutes is enough to be alerted.
const DATABASE_DOWN_THROTTLE_MS = 5 * 60_000;


export function getLive(req, res) {
    res.json({ status: "ok" });
}

export async function getHealth(req, res) {
    const databaseUp = await healthService.isDatabaseUp();

    if (!databaseUp){
        try {
            monitoring.captureError(
                new Error('Database health check failed'),
                req,
                { throttleKey: 'health-database', throttleMs: DATABASE_DOWN_THROTTLE_MS }
            );
        } catch {
            // Error tracking must never change the health answer.
        }

        return res.status(503).json({ status: 'degraded', database: 'down'});
    }

    res.json({ status: 'ok', database: 'up' });
}