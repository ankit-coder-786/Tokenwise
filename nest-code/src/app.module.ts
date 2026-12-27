import { Module } from '@nestjs/common';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { TokenwiseModule } from './api/tokenwise/tokenwise.module.js';
import { ConfigModule } from "@nestjs/config";
import { DatabaseModule } from './database/database.module.js';

@Module({
  imports: [
    TokenwiseModule,
    ConfigModule.forRoot({isGlobal: true}),
    DatabaseModule
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
