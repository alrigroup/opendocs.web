/*
 * Copyright (c) 2026 ALRIGROUP and its affiliates.
 * Engineered and maintained by ALRI Development.
 *
 * Governed under the ARGLP (ALRI GROUP LICENSE PERMISSIVE).
 */

/*
 * ARWS route registrar for the OpenDocs worker.
 *
 * The portal serves the SPA from the ARWE unit and calls the worker on the same
 * origin (`/arapi/opendocs/*`). Nested proxy prefixes cannot be declared in
 * `storage/arws/arws.cfg` because the loader strips the leading slash before
 * validation, so the only supported path is dynamic registration over the
 * gateway IPC — exactly what ARWE units do for their own assets.
 *
 * The gateway binds a registration to the control connection and removes the
 * routes when that connection closes, so this process must stay connected and
 * re-register after a gateway restart.
 */

import { connect } from 'node:net';

const GATEWAY_HOST = process.env.OPENDOCS_ARWS_HOST ?? '127.0.0.1';
const GATEWAY_PORT = Number(process.env.OPENDOCS_ARWS_PORT ?? 9500);
const WORKER_TARGET = process.env.OPENDOCS_ARWS_TARGET ?? 'http://127.0.0.1:9680';
const RECONNECT_MS = 5_000;

const IPC_REGISTER = 1;
const IPC_ACK = 6;
const IPC_ERROR = 7;

const ROUTES = [
  { host: 'opendocs.alrigroup.com', mode: 'production' },
  { host: 'opendocs.localhost', mode: 'test' },
];

const log = (message) => {
  process.stdout.write(`[${new Date().toISOString()}] [OPENDOCS_REGISTRAR] ${message}\n`);
};

const frame = (type, text) => {
  const payload = Buffer.from(`${text}\0`, 'utf8');
  const header = Buffer.alloc(5);
  header.writeUInt32BE(payload.length, 0);
  header[4] = type;
  return Buffer.concat([header, payload]);
};

const registrationLine = ({ host, mode }) =>
  `opendocs-worker /arapi/opendocs/* * ${host} ${mode} proxy=${WORKER_TARGET} type=proxy`;

const connectGateway = () => {
  let buffer = Buffer.alloc(0);
  const socket = connect({ host: GATEWAY_HOST, port: GATEWAY_PORT });
  socket.setNoDelay(true);

  socket.on('connect', () => {
    log(`connected to ${GATEWAY_HOST}:${GATEWAY_PORT}`);
    for (const route of ROUTES) {
      socket.write(frame(IPC_REGISTER, registrationLine(route)));
    }
  });

  socket.on('data', (chunk) => {
    buffer = Buffer.concat([buffer, chunk]);
    while (buffer.length >= 5) {
      const length = buffer.readUInt32BE(0);
      if (buffer.length < 5 + length) break;
      const type = buffer[4];
      const payload = buffer.subarray(5, 5 + length).toString('utf8').replace(/\0+$/, '');
      buffer = buffer.subarray(5 + length);
      if (type === IPC_ACK) log(`route accepted ${payload}`);
      else if (type === IPC_ERROR) log(`route rejected ${payload}`);
    }
  });

  let scheduled = false;
  const retry = (reason) => {
    if (scheduled) return;
    scheduled = true;
    socket.destroy();
    log(`${reason}; retrying in ${RECONNECT_MS / 1000}s`);
    setTimeout(connectGateway, RECONNECT_MS);
  };

  socket.on('error', (error) => retry(`gateway error: ${error.message}`));
  socket.on('close', () => retry('gateway connection closed'));

  return socket;
};

process.on('SIGTERM', () => process.exit(0));
process.on('SIGINT', () => process.exit(0));

log(`registering /arapi/opendocs/* -> ${WORKER_TARGET}`);
connectGateway();
