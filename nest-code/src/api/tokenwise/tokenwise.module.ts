// src/api/tokenwise.module.ts
import { Module } from '@nestjs/common';
import { TokenwiseService } from './tokenwise.service.js';
import { TokenwiseController } from './tokenwise.controller.js';
import { DatabaseModule } from '../../database/database.module.js';

@Module({
  imports: [DatabaseModule],
  controllers: [TokenwiseController],
  providers: [TokenwiseService],
})
export class TokenwiseModule {}