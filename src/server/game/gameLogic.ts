import { PlayerState, GameState, Direction } from "../../shared/types/api";

const GRID_SIZE = 600;
const CELL_SIZE = 8;

export const DIRECTIONS = {
  UP: { x: 0, y: -1 },
  DOWN: { x: 0, y: 1 },
  LEFT: { x: -1, y: 0 },
  RIGHT: { x: 1, y: 0 },
};

const COLORS = ['#00ffff', '#ff00ff', '#ffff00', '#00ff00'];

// Helper function to compare directions by value
const directionsEqual = (dir1: { x: number; y: number }, dir2: { x: number; y: number }) => {
  return dir1.x === dir2.x && dir1.y === dir2.y;
};

// Check collision for a position
export const checkCollision = (
  x: number,
  y: number,
  playerTrail: [number, number][],
  allPlayers: Record<string, PlayerState>,
  excludePlayerId: string,
  gridSize: number = GRID_SIZE
): boolean => {
  // Check wall collision
  if (x < 0 || x >= gridSize || y < 0 || y >= gridSize) {
    return true;
  }

  // Check self collision - skip only the very last position (current head position)
  const skipCount = 1;
  for (let i = 0; i < playerTrail.length - skipCount; i++) {
    const [tx, ty] = playerTrail[i];
    if (tx === x && ty === y) {
      return true;
    }
  }

  // Check collision with ALL other players' trails (including dead players)
  for (const [playerId, player] of Object.entries(allPlayers)) {
    if (playerId === excludePlayerId) continue;
    
    // Check against all trail positions
    for (let i = 0; i < player.trail.length; i++) {
      const [tx, ty] = player.trail[i];
      if (tx === x && ty === y) {
        return true;
      }
    }
    
    // Also check against the player's current position (head)
    if (player.x === x && player.y === y) {
      return true;
    }
  }

  return false;
};

// Initialize a new game state
export const initializeGameState = (): GameState => {
  return {
    gameActive: false,
    players: {},
    startTime: null,
    winner: null,
  };
};

// Add a player to the game
export const addPlayer = (
  gameState: GameState,
  playerId: string,
  username: string
): PlayerState => {
  const playerCount = Object.keys(gameState.players).length;
  // Ensure spawn offset is an integer multiple of CELL_SIZE for clean grid alignment
  const spawnOffset = Math.round(Math.min(100, GRID_SIZE * 0.15) / CELL_SIZE) * CELL_SIZE;
  
  const spawnPositions = [
    { x: spawnOffset, y: spawnOffset, direction: DIRECTIONS.RIGHT },
    { x: GRID_SIZE - spawnOffset, y: GRID_SIZE - spawnOffset, direction: DIRECTIONS.LEFT },
    { x: spawnOffset, y: GRID_SIZE - spawnOffset, direction: DIRECTIONS.UP },
    { x: GRID_SIZE - spawnOffset, y: spawnOffset, direction: DIRECTIONS.DOWN },
  ];

  const spawn = spawnPositions[playerCount % spawnPositions.length];
  const color = COLORS[playerCount % COLORS.length];

  const player: PlayerState = {
    id: playerId,
    username,
    x: spawn.x,
    y: spawn.y,
    direction: spawn.direction,
    trail: [[spawn.x, spawn.y]],
    alive: true,
    color,
    score: 0,
  };

  gameState.players[playerId] = player;
  return player;
};

// Remove a player from the game
export const removePlayer = (gameState: GameState, playerId: string): void => {
  delete gameState.players[playerId];
};

// Start the game
export const startGame = (gameState: GameState): boolean => {
  const playerCount = Object.keys(gameState.players).length;
  if (playerCount < 2) {
    return false; // Need at least 2 players
  }

  gameState.gameActive = true;
  gameState.startTime = Date.now();
  gameState.winner = null;

  // Reset all players to starting positions
  const playerIds = Object.keys(gameState.players);
  // Ensure spawn offset is an integer multiple of CELL_SIZE for clean grid alignment
  const spawnOffset = Math.round(Math.min(100, GRID_SIZE * 0.15) / CELL_SIZE) * CELL_SIZE;
  const spawnPositions = [
    { x: spawnOffset, y: spawnOffset, direction: DIRECTIONS.RIGHT },
    { x: GRID_SIZE - spawnOffset, y: GRID_SIZE - spawnOffset, direction: DIRECTIONS.LEFT },
    { x: spawnOffset, y: GRID_SIZE - spawnOffset, direction: DIRECTIONS.UP },
    { x: GRID_SIZE - spawnOffset, y: spawnOffset, direction: DIRECTIONS.DOWN },
  ];

  playerIds.forEach((playerId, index) => {
    const spawn = spawnPositions[index % spawnPositions.length];
    const player = gameState.players[playerId];
    player.x = spawn.x;
    player.y = spawn.y;
    player.direction = spawn.direction;
    player.trail = [[spawn.x, spawn.y]];
    player.alive = true;
    player.score = 0;
  });

  return true;
};

// Process a player's input and update game state
export const processPlayerInput = (
  gameState: GameState,
  playerId: string,
  directionInput: Direction
): { success: boolean; crashed: boolean } => {
  if (!gameState.gameActive) {
    return { success: false, crashed: false };
  }

  const player = gameState.players[playerId];
  if (!player || !player.alive) {
    return { success: false, crashed: false };
  }

  // Map direction string to direction object
  let newDirection: { x: number; y: number };
  switch (directionInput) {
    case 'UP':
      newDirection = DIRECTIONS.UP;
      break;
    case 'DOWN':
      newDirection = DIRECTIONS.DOWN;
      break;
    case 'LEFT':
      newDirection = DIRECTIONS.LEFT;
      break;
    case 'RIGHT':
      newDirection = DIRECTIONS.RIGHT;
      break;
    default:
      return { success: false, crashed: false };
  }

  // Prevent reversing direction
  if (directionsEqual(player.direction, DIRECTIONS.UP) && directionsEqual(newDirection, DIRECTIONS.DOWN)) {
    return { success: false, crashed: false };
  }
  if (directionsEqual(player.direction, DIRECTIONS.DOWN) && directionsEqual(newDirection, DIRECTIONS.UP)) {
    return { success: false, crashed: false };
  }
  if (directionsEqual(player.direction, DIRECTIONS.LEFT) && directionsEqual(newDirection, DIRECTIONS.RIGHT)) {
    return { success: false, crashed: false };
  }
  if (directionsEqual(player.direction, DIRECTIONS.RIGHT) && directionsEqual(newDirection, DIRECTIONS.LEFT)) {
    return { success: false, crashed: false };
  }

  // Calculate new position
  const newX = Math.round(player.x + newDirection.x * CELL_SIZE);
  const newY = Math.round(player.y + newDirection.y * CELL_SIZE);

  // Check collision - include current position in trail
  const trailWithCurrent = [...player.trail, [player.x, player.y]];
  const collision = checkCollision(newX, newY, trailWithCurrent, gameState.players, playerId);

  if (collision) {
    player.alive = false;
    return { success: true, crashed: true };
  }

  // Update player position
  player.x = newX;
  player.y = newY;
  player.direction = newDirection;
  player.trail = [...player.trail, [player.x, player.y]];

  return { success: true, crashed: false };
};

// Check if game is over and return winner
export const checkGameOver = (gameState: GameState): PlayerState | null => {
  if (!gameState.gameActive) {
    return null;
  }

  const alivePlayers = Object.values(gameState.players).filter(p => p.alive);
  
  if (alivePlayers.length === 0) {
    // Draw - no winner
    gameState.gameActive = false;
    gameState.winner = null;
    return null;
  }

  if (alivePlayers.length === 1) {
    // We have a winner
    gameState.gameActive = false;
    gameState.winner = alivePlayers[0].id;
    return alivePlayers[0];
  }

  return null; // Game still in progress
};
