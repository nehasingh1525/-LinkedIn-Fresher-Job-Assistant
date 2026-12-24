import { spawn } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import mongoose from 'mongoose';
import { resetEnvCache } from '../../src/config/env.js';

const MONGOD_PATHS = [
  process.env.MONGOD_PATH,
  'C:\\Program Files\\MongoDB\\Server\\8.2\\bin\\mongod.exe',
  'C:\\Program Files\\MongoDB\\Server\\8.0\\bin\\mongod.exe',
  'C:\\Program Files\\MongoDB\\Server\\7.0\\bin\\mongod.exe',
  'mongod'
].filter(Boolean);

function findMongodExecutable() {
  for (const candidate of MONGOD_PATHS) {
    if (candidate === 'mongod' || fs.existsSync(candidate)) return candidate;
  }
  throw new Error('Could not find mongod executable for integration tests.');
}

function getFreePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
    server.on('error', reject);
  });
}

function waitForPort(port, timeoutMs = 15000) {
  const start = Date.now();
  return new Promise((resolve, reject) => {
    const attempt = () => {
      const socket = net.connect(port, '127.0.0.1');
      socket.once('connect', () => {
        socket.end();
        resolve();
      });
      socket.once('error', () => {
        socket.destroy();
        if (Date.now() - start > timeoutMs) {
          reject(new Error(`Timed out waiting for test mongod on port ${port}`));
        } else {
          setTimeout(attempt, 150);
        }
      });
    };
    attempt();
  });
}

export async function startTestDatabase() {
  const port = await getFreePort();
  const dbPath = fs.mkdtempSync(path.join(os.tmpdir(), 'nextstep-mongo-'));
  const mongodBin = findMongodExecutable();

  const proc = spawn(mongodBin, [
    '--dbpath', dbPath,
    '--port', String(port),
    '--bind_ip', '127.0.0.1',
    '--quiet'
  ], { stdio: 'ignore' });

  await waitForPort(port);

  const uri = `mongodb://127.0.0.1:${port}/nextstep_test`;
  process.env.NODE_ENV = 'test';
  process.env.MONGODB_URI = uri;
  process.env.JWT_SECRET = 'test_jwt_secret_key_with_more_than_32_characters_12345';
  process.env.CLIENT_ORIGIN = 'http://localhost:5173';
  process.env.ADMIN_EMAIL = 'admin@nextstep.test';
  resetEnvCache();

  await mongoose.connect(uri);

  return {
    uri,
    async clear() {
      const collections = mongoose.connection.collections;
      for (const key of Object.keys(collections)) {
        await collections[key].deleteMany({});
      }
    },
    async stop() {
      await mongoose.disconnect();
      proc.kill('SIGTERM');
      await new Promise((r) => setTimeout(r, 400));
      fs.rmSync(dbPath, { recursive: true, force: true });
    }
  };
}
