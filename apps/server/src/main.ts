import { Logger } from '@nestjs/common';
import { createApp } from './app.js';
import { loadConfig } from './common/config.js';

const config = loadConfig();
const app = await createApp(config, process.env['LOG_LEVEL'] ?? 'info');
await app.listen(config.port, '0.0.0.0');
new Logger('Main').log(`CONSPIRAÇÃO ouvindo na porta ${config.port}`);
