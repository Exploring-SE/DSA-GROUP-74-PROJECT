import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { createApp } from './http/app.js';
import { getPort } from './config.js';
import { createSqliteRepository } from './repositories/sqlite.js';
import { assertTokenSecret } from './lib/token.js';

export function startServer({ port = getPort(), app, repository, logger = console } = {}) {
  const server = app ?? createApp({ repository: repository ?? createSqliteRepository() });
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
    startServer();
  } catch (error) {
    console.error(`Server could not start: ${error.message}`);
    process.exitCode = 1;
  }
}
