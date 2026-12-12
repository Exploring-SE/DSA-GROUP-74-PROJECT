import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { createApp } from './http/app.js';
import { getPort } from './config.js';
import { createSqliteRepository } from './repositories/sqlite.js';
import { assertTokenSecret } from './lib/token.js';
import { assertTicketSecret } from './lib/ticketToken.js';
import { createClock } from './lib/clock.js';
import { createSeatService } from './services/seatService.js';
import { runMaintenance } from './jobs/maintenance.js';

export function startServer({
  port = getPort(),
  app,
  repository,
  logger = console,
  maintenanceIntervalMs = 30 * 1000,
  holdTimeMs = 15 * 60 * 1000,
  clock = createClock(),
  maintenance,
} = {}) {
  const dataRepository = repository ?? createSqliteRepository();
  const server = app ?? createApp({ repository: dataRepository, clock });
  let maintenanceTimer;
  const runJob = maintenance ?? (() => {
    const seats = createSeatService(dataRepository, clock);
    return runMaintenance({
      repository: dataRepository,
      seatService: seats,
      clock,
      holdTimeMs,
    });
  });

  maintenanceTimer = setInterval(() => {
    Promise.resolve(runJob()).catch((error) => {
      logger.error(`Maintenance failed: ${error.message}`);
    });
  }, maintenanceIntervalMs);
  maintenanceTimer.unref?.();

  const closeServer = server.close.bind(server);
  server.close = (callback) => {
    clearInterval(maintenanceTimer);
    return closeServer(callback);
  };
  server.once('error', (error) => {
    logger.error(`Server failed to start on port ${port}: ${error.message}`);
    process.exitCode = 1;
  });

  server.listen(port, () => {
    const address = server.address();
    const listeningPort = typeof address === 'object' && address !== null ? address.port : port;
    logger.log(`Server listening on port ${listeningPort}.`);
  });

  return server;
}

const isMainModule = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMainModule) {
  try {
    assertTokenSecret();
    assertTicketSecret();
    startServer();
  } catch (error) {
    console.error(`Server could not start: ${error.message}`);
    process.exitCode = 1;
  }
}
