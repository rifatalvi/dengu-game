import { FastifyRequest } from 'fastify';
import { GameService } from './game.service';
export declare class GameController {
    private readonly gameService;
    constructor(gameService: GameService);
    start(req: FastifyRequest): Promise<{
        sessionToken: string;
        expiresAt: string;
        serverTime: string;
    }>;
}
