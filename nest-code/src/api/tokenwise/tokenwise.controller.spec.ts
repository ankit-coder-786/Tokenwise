import { Test, TestingModule } from '@nestjs/testing';
import { TokenwiseController } from './tokenwise.controller.js';
import { TokenwiseService } from './tokenwise.service.js';

describe('TokenwiseController', () => {
  let controller: TokenwiseController;

  const mockTokenwiseService = {};

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [TokenwiseController],
      providers: [
        {
          provide: TokenwiseService,
          useValue: mockTokenwiseService,
        },
      ],
    }).compile();

    controller = module.get<TokenwiseController>(TokenwiseController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });
});
