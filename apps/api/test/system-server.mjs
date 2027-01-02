// Run a separate Nest process so the system test can prove disk persistence across restarts.
import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from '../dist/app.module.js';
import { configureHttp } from '../dist/config/http.js';

const app = await NestFactory.create(AppModule, { logger: ['error'] });
configureHttp(app);
await app.listen(0, '127.0.0.1');
process.once('disconnect', async () => {
  await app.close();
});
process.send(await app.getUrl());
