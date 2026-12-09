import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  // No login in this showcase. Allow the web app's origins (comma separated), or any origin if unset.
  const origins = process.env.WEB_ORIGIN?.split(',').map((s) => s.trim()).filter(Boolean);
  app.enableCors({ origin: origins?.length ? origins : true });
  await app.listen(process.env.PORT ?? 3001);
}
bootstrap();
