export type InitResponse = {
  type: "init";
  postId: string;
  username: string;
};

// Game state types
export type Direction = 'UP' | 'DOWN' | 'LEFT' | 'RIGHT';

export type PlayerState = {
  id: string;
  username: string;
  x: number;
  y: number;
  direction: { x: number; y: number };
  trail: [number, number][];
  alive: boolean;
  color: string;
  score: number;
};

export type GameState = {
  gameActive: boolean;
  players: Record<string, PlayerState>;
  startTime: number | null;
  winner: string | null;
};

// Client → Server messages
export type JoinGameRequest = {
  type: 'join-game';
  username: string;
};

export type PlayerInputRequest = {
  type: 'player-input';
  direction: Direction;
};

export type LeaveGameRequest = {
  type: 'leave-game';
};

// Server → Client messages (via Realtime)
export type GameStateMessage = {
  type: 'game-state';
  players: PlayerState[];
  timestamp: number;
};

export type PlayerJoinedMessage = {
  type: 'player-joined';
  player: PlayerState;
};

export type PlayerCrashedMessage = {
  type: 'player-crashed';
  playerId: string;
};

export type GameOverMessage = {
  type: 'game-over';
  winner: PlayerState | null;
};

export type GameStartMessage = {
  type: 'game-start';
  players: PlayerState[];
};

// API request/response types
export type JoinGameResponse = {
  success: boolean;
  playerId: string;
  gameState?: GameState;
  error?: string;
};

export type PlayerInputResponse = {
  success: boolean;
  error?: string;
};

export type StartGameResponse = {
  success: boolean;
  error?: string;
};
