import { type INestApplication, ValidationPipe } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import type { RequestHandler } from 'express';
import { readFileSync } from 'node:fs';
import { ErrorFilter } from '../common/filters/error.filter.js';

export function browserOrigins() {
  const production = process.env.NODE_ENV === 'production';
  const origins = process.env.WEB_ORIGIN?.split(',').map((value) => value.trim()).filter(Boolean) ?? [];
  if (!origins.length) {
    if (production) throw new Error('Set WEB_ORIGIN to the deployed web application origin.');
    return ['http://localhost:5173', 'http://127.0.0.1:5173'];
  }
  return origins.map((value) => {
    const url = new URL(value);
    if (url.origin !== value.replace(/\/$/, '') || !(url.protocol === 'https:' || (!production && url.protocol === 'http:'))) {
      throw new Error('Invalid WEB_ORIGIN. Use only HTTPS origins in production.');
    }
    return url.origin;
  });
}

export function configureHttp(app: INestApplication) {
  app.setGlobalPrefix('v1');
  app.useSecurityHeaders({ xFrameOptions: { action: 'deny' } });
  const noStore: RequestHandler = (_request, response, next) => {
    response.set('Cache-Control', 'no-store');
    next();
  };
  app.use(noStore);
  app.enableCors({
    origin: browserOrigins(),
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Authorization', 'Content-Type'],
  });
  app.useGlobalFilters(new ErrorFilter());
  app.useGlobalPipes(new ValidationPipe({
    transform: true,
    whitelist: true,
    forbidNonWhitelisted: true,
    forbidUnknownValues: true,
    validationError: { target: false, value: false },
  }));

  const config = new DocumentBuilder().setTitle('EV360 API').setVersion('1').setOpenAPIVersion('3.1.0')
    .addBearerAuth()
    .addGlobalResponse(...[400, 401, 403, 404, 409, 429, 500, 503].map((status) => ({
      status, description: 'Request failed', schema: { $ref: '#/components/schemas/ApiError' },
    })))
    .build();
  const document = SwaggerModule.createDocument(app, config);
  const contracts = JSON.parse(readFileSync(new URL('../contract-schemas.json', import.meta.url), 'utf8'));
  document.components ??= {};
  document.components.schemas = { ...contracts, ...document.components.schemas };
  SwaggerModule.setup('docs', app, document, {
    ui: process.env.NODE_ENV !== 'production',
    raw: ['json'],
    jsonDocumentUrl: '/v1/openapi.json',
  });
}
