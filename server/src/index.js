import { getEnv } from './config/env.js';
import { connectDatabase } from './config/db.js';
import { createApp } from './app.js';
import { ensureDefaultJobSources } from './services/jobs/jobDiscoveryService.js';

try {
  const env = getEnv();
  await connectDatabase(env.MONGODB_URI);
  await ensureDefaultJobSources();
  const app = createApp();
  app.listen(env.PORT, () => {
    console.log(`NextStep API listening on http://localhost:${env.PORT}`);
  });
} catch (error) {
  console.error('Failed to start NextStep server:', error.message);
  process.exit(1);
}
