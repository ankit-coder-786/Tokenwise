import { Test, TestingModule } from '@nestjs/testing';
import { TokenwiseController } from './tokenwise.controller.js';

describe('TokenwiseController', () => {
  let controller: TokenwiseController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [TokenwiseController],
    }).compile();

    controller = module.get<TokenwiseController>(TokenwiseController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });
});
