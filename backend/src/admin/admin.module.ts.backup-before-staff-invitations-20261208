import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { AdminController } from './admin.controller';
import { JwtAuthGuard } from '../common/jwt-auth.guard';
import { PermissionsGuard } from '../common/permissions.guard';
@Module({ imports: [JwtModule.register({})], controllers: [AdminController], providers: [JwtAuthGuard, PermissionsGuard] })
export class AdminModule {}
