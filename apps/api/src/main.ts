import 'reflect-metadata';
import { existsSync } from 'node:fs';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';

// Local settings. Values already set in the shell or by the host win over the file.
if (existsSync('.env')) process.loadEnvFile('.env');

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  // Web origins allowed to call the API (comma separated), or any origin if unset.
  const origins = process.env.WEB_ORIGIN?.split(',').map((s) => s.trim()).filter(Boolean);
  app.enableCors({ origin: origins?.length ? origins : true });
  await app.listen(process.env.PORT || 3000);
}
bootstrap();
