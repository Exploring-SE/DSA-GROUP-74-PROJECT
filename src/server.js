import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { createApp } from './http/app.js';
import { getPort } from './config.js';

export function startServer({ port = getPort(), app = createApp(), logger = console } = {}) {
  app.once('error', (error) => {
    logger.error(`Server failed to start on port ${port}: ${error.message}`);
    process.exitCode = 1;
  });

  app.listen(port, () => {
    const address = app.address();
    const listeningPort = typeof address === 'object' && address !== null ? address.port : port;
    logger.log(`Server listening on port ${listeningPort}.`);
  });

  return app;
}

const isMainModule = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMainModule) {
  try {
    startServer();
  } catch (error) {
    console.error(`Server could not start: ${error.message}`);
    process.exitCode = 1;
  }
}
