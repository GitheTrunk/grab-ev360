import { ArgumentsHost, Catch, ExceptionFilter, HttpException, Logger } from '@nestjs/common';
import type { Response } from 'express';
import type { ApiError } from '@ev360/contracts';

@Catch()
export class ErrorFilter implements ExceptionFilter {
  private readonly logger = new Logger('HTTP');

  catch(error: unknown, host: ArgumentsHost) {
    const response = host.switchToHttp().getResponse<Response>();
    const statusCode = error instanceof HttpException ? error.getStatus() : 500;
    let message = 'The server could not complete the request';
    if (error instanceof HttpException && statusCode < 500) {
      const body = error.getResponse();
      const reason = typeof body === 'string' ? body : (body as { message?: string | string[] }).message;
      message = (Array.isArray(reason) ? reason[0] : reason) || error.message;
    } else {
      this.logger.error(`Request failed (${statusCode}) ${error instanceof Error ? error.name : 'Unknown error'}`);
    }
    response.status(statusCode).json({ statusCode, message } satisfies ApiError);
  }
}
