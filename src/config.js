const DEFAULT_PORT = 3000;
const MAX_PORT = 65535;

export function getPort(environment = process.env) {
  const rawPort = environment.PORT;
  if (rawPort === undefined) return DEFAULT_PORT;

  const port = Number(rawPort);
  if (!Number.isInteger(port) || port < 1 || port > MAX_PORT) {
    throw new Error(`PORT must be a whole number between 1 and ${MAX_PORT}.`);
  }

  return port;
}
