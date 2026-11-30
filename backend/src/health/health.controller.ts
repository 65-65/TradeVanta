import { Controller, Get } from '@nestjs/common';
@Controller('health')
export class HealthController { @Get() check() { return { status: 'ok', service: 'tradevanta-api', release: '0.2.0', timestamp: new Date().toISOString() }; } }
