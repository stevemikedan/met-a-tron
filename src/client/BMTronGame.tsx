import React, { useEffect, useRef, useState, useCallback } from 'react';

const BASE_GRID_SIZE = 600;
const CELL_SIZE = 8;
const SPEED = 80;

// Calculate responsive grid size based on viewport
const getGridSize = (): number => {
  if (typeof window === 'undefined') return BASE_GRID_SIZE;
  
  const viewportWidth = window.innerWidth;
  const viewportHeight = window.innerHeight;
  
  // Reserve space for padding, title, and player status
  const padding = 32; // 16px on each side
  const titleHeight = 120;
  const statusHeight = 80;
  
  const availableWidth = viewportWidth - padding;
  const availableHeight = viewportHeight - padding - titleHeight - statusHeight;
  
  // Use the smaller dimension to ensure it fits
  const maxSize = Math.min(availableWidth, availableHeight);
  
  // Clamp between 300 (mobile) and 600 (desktop)
  const gridSize = Math.max(300, Math.min(maxSize, BASE_GRID_SIZE));
  
  // Round down to nearest multiple of CELL_SIZE for clean grid
  return Math.floor(gridSize / CELL_SIZE) * CELL_SIZE;
};

const COLORS = {
  player: '#00ffff',
  ai1: '#ff00ff',
  ai2: '#ffff00',
  ai3: '#00ff00',
};

// Available colors for player selection
const AVAILABLE_COLORS = [
  { name: 'Cyan', hex: '#00ffff' },
  { name: 'Magenta', hex: '#ff00ff' },
  { name: 'Yellow', hex: '#ffff00' },
  { name: 'Green', hex: '#00ff00' },
];

// Keyboard schemes for up to 4 players
const KEYBOARD_SCHEMES = [
  { name: 'Player 1 (Arrows)', keys: { up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight' } },
  { name: 'Player 2 (WASD)', keys: { up: 'w', down: 's', left: 'a', right: 'd' } },
  { name: 'Player 3 (GHJY)', keys: { up: 'g', down: 'h', left: 'j', right: 'y' } },
  { name: 'Player 4 (KL;O)', keys: { up: 'k', down: 'l', left: ';', right: 'o' } },
];

const DIRECTIONS = {
  UP: { x: 0, y: -1 },
  DOWN: { x: 0, y: 1 },
  LEFT: { x: -1, y: 0 },
  RIGHT: { x: 1, y: 0 },
};

const BMTronGame = () => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [gameState, setGameState] = useState<'setup' | 'keyMapping' | 'playing' | 'gameOver'>('setup');
  const [gameMode, setGameMode] = useState<'single' | 'local'>('single');
  const [aiCount, setAiCount] = useState(1);
  const [humanPlayerCount, setHumanPlayerCount] = useState(2); // For local multiplayer
  const [aiDifficulty, setAiDifficulty] = useState<'easy' | 'medium' | 'hard'>('medium');
  const [gridSize, setGridSize] = useState(getGridSize());
  const [players, setPlayers] = useState<Array<{
    id: number;
    isAI: boolean;
    controlSchemeIndex: number; // 0-3 for keyboard schemes
    x: number;
    y: number;
    direction: { x: number; y: number };
    trail: [number, number][];
    alive: boolean;
    color: string;
    score: number;
  }>>([]);
  const [playerColors, setPlayerColors] = useState<string[]>(['#00ffff', '#ff00ff', '#ffff00', '#00ff00']);
  const [winner, setWinner] = useState<typeof players[0] | null>(null);
  const gameLoopRef = useRef<NodeJS.Timeout | null>(null);
  const keysPressed = useRef<Record<string, boolean>>({});
  const [isTouchDevice, setIsTouchDevice] = useState(false);

  // Detect touch device
  useEffect(() => {
    const checkTouchDevice = () => {
      setIsTouchDevice('ontouchstart' in window || navigator.maxTouchPoints > 0);
    };
    checkTouchDevice();
    window.addEventListener('resize', checkTouchDevice);
    return () => window.removeEventListener('resize', checkTouchDevice);
  }, []);

  // Handle touch direction input - memoized to prevent recreation
  const handleTouchDirection = useCallback((direction: { x: number; y: number }, playerId: number) => {
    if (gameState !== 'playing') return;
    
    setPlayers((prevPlayers) => {
      const player = prevPlayers.find(p => p.id === playerId);
      if (!player || player.isAI || !player.alive) {
        return prevPlayers;
      }

      // Prevent reversing direction
      if (player.direction.x === -direction.x && player.direction.y === -direction.y) {
        return prevPlayers;
      }

      // Map direction to key codes for the game loop
      let keyToPress: string | null = null;
      if (direction.x === 0 && direction.y === -1) {
        // UP
        keyToPress = playerId === 0 ? 'ArrowUp' : 'w';
      } else if (direction.x === 0 && direction.y === 1) {
        // DOWN
        keyToPress = playerId === 0 ? 'ArrowDown' : 's';
      } else if (direction.x === -1 && direction.y === 0) {
        // LEFT
        keyToPress = playerId === 0 ? 'ArrowLeft' : 'a';
      } else if (direction.x === 1 && direction.y === 0) {
        // RIGHT
        keyToPress = playerId === 0 ? 'ArrowRight' : 'd';
      }

      if (keyToPress) {
        // Set the key as pressed so game loop will process it
        keysPressed.current[keyToPress] = true;
        
        // Also directly update direction for immediate response
        return prevPlayers.map((p) => 
          p.id === playerId 
            ? { ...p, direction }
            : p
        );
      }

      return prevPlayers;
    });
  }, [gameState]);

  // Handle window resize
  useEffect(() => {
    const handleResize = () => {
      setGridSize(getGridSize());
    };

    window.addEventListener('resize', handleResize);
    handleResize(); // Initial calculation

    return () => window.removeEventListener('resize', handleResize);
  }, []);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      keysPressed.current[e.key] = true;
      if (e.key === 'ArrowUp' || e.key === 'ArrowDown' || 
          e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault();
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      keysPressed.current[e.key] = false;
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, []);

  const initializePlayers = () => {
    const playersList: typeof players = [];
    
    // Ensure spawn offset is an integer multiple of CELL_SIZE for clean grid alignment
    const spawnOffset = Math.round(Math.min(100, gridSize * 0.15) / CELL_SIZE) * CELL_SIZE;
    const spawnPositions = [
      { x: spawnOffset, y: spawnOffset, direction: DIRECTIONS.RIGHT },
      { x: gridSize - spawnOffset, y: gridSize - spawnOffset, direction: DIRECTIONS.LEFT },
      { x: spawnOffset, y: gridSize - spawnOffset, direction: DIRECTIONS.UP },
      { x: gridSize - spawnOffset, y: spawnOffset, direction: DIRECTIONS.DOWN },
    ];

    if (gameMode === 'local') {
      // Local multiplayer: up to 4 humans + optional AI
      const numHumans = humanPlayerCount; // 1-4 human players
      const totalPlayers = Math.min(numHumans + aiCount, 4);
      const aiStartIndex = numHumans;
      
      for (let i = 0; i < totalPlayers; i++) {
        const spawn = spawnPositions[i];
        const isAI = i >= aiStartIndex;
        playersList.push({
          id: i,
          isAI,
          controlSchemeIndex: isAI ? -1 : i, // Humans use keyboard scheme index, AI has none
          x: spawn.x,
          y: spawn.y,
          direction: spawn.direction,
          trail: [[spawn.x, spawn.y]],
          alive: true,
          color: playerColors[i],
          score: 0,
        });
      }
    } else {
      // Single player: 1 human + AI
      const totalPlayers = 1 + aiCount;
      for (let i = 0; i < totalPlayers; i++) {
        const spawn = spawnPositions[i];
        playersList.push({
          id: i,
          isAI: i > 0,
          controlSchemeIndex: i === 0 ? 0 : -1, // Player 0 uses arrow keys
          x: spawn.x,
          y: spawn.y,
          direction: spawn.direction,
          trail: [[spawn.x, spawn.y]],
          alive: true,
          color: playerColors[i],
          score: 0,
        });
      }
    }

    return playersList;
  };

  const startGame = () => {
    if (gameMode === 'local') {
      setGameState('keyMapping');
    } else {
      setGameState('playing');
    }
    setPlayers(initializePlayers());
    setWinner(null);
  };

  // Helper function to compare directions by value
  const directionsEqual = (dir1: { x: number; y: number }, dir2: { x: number; y: number }) => {
    return dir1.x === dir2.x && dir1.y === dir2.y;
  };

  const checkCollision = (x: number, y: number, playerTrail: [number, number][], allPlayers: typeof players, excludePlayerId: number) => {
    // Ensure x and y are valid numbers
    if (typeof x !== 'number' || typeof y !== 'number' || isNaN(x) || isNaN(y)) {
      console.warn('Invalid collision check coordinates:', x, y);
      return true;
    }

    // Check wall collision - use exact bounds
    if (x < 0 || x >= gridSize || y < 0 || y >= gridSize) {
      return true;
    }

    // Check self collision - skip only the very last position (current head position)
    // This prevents immediate self-collision but catches all trail collisions
    const skipCount = 1;
    for (let i = 0; i < playerTrail.length - skipCount; i++) {
      const [tx, ty] = playerTrail[i];
      // Use exact position matching instead of distance check
      if (tx === x && ty === y) {
        return true;
      }
    }

    // Check collision with ALL other players' trails (including dead players)
    for (let otherPlayer of allPlayers) {
      if (otherPlayer.id === excludePlayerId) continue;
      
      // Build complete trail for other player (trail + current position)
      const otherPlayerFullTrail = [...otherPlayer.trail, [otherPlayer.x, otherPlayer.y]];
      
      // Check against all trail positions including current position
      for (let i = 0; i < otherPlayerFullTrail.length; i++) {
        const [tx, ty] = otherPlayerFullTrail[i];
        // Use exact position matching
        if (tx === x && ty === y) {
          return true;
        }
      }
    }

    return false;
  };

  const countSurroundingSpace = (x: number, y: number, allPlayers: typeof players, excludeId: number) => {
    let freeSpace = 0;
    const checkRadius = 3;
    
    for (let dx = -checkRadius; dx <= checkRadius; dx++) {
      for (let dy = -checkRadius; dy <= checkRadius; dy++) {
        const checkX = x + dx * CELL_SIZE;
        const checkY = y + dy * CELL_SIZE;
        
        if (!checkCollision(checkX, checkY, [], allPlayers, excludeId)) {
          freeSpace++;
        }
      }
    }
    
    return freeSpace;
  };

  const getAIMove = (player: typeof players[0], allPlayers: typeof players) => {
    const possibleDirections = [DIRECTIONS.UP, DIRECTIONS.DOWN, DIRECTIONS.LEFT, DIRECTIONS.RIGHT];
    
    // Include current position in trail for collision checking (same as game loop)
    const trailWithCurrent = [...player.trail, [player.x, player.y]];
    
    // Filter out reverse direction AND directions that would cause immediate collision
    const validDirections = possibleDirections.filter(dir => {
      // Prevent 180-degree turns (same as human players)
      if (directionsEqual(player.direction, DIRECTIONS.UP) && directionsEqual(dir, DIRECTIONS.DOWN)) return false;
      if (directionsEqual(player.direction, DIRECTIONS.DOWN) && directionsEqual(dir, DIRECTIONS.UP)) return false;
      if (directionsEqual(player.direction, DIRECTIONS.LEFT) && directionsEqual(dir, DIRECTIONS.RIGHT)) return false;
      if (directionsEqual(player.direction, DIRECTIONS.RIGHT) && directionsEqual(dir, DIRECTIONS.LEFT)) return false;
      
      // Check if this direction would cause immediate collision
      const nextX = Math.round(player.x + dir.x * CELL_SIZE);
      const nextY = Math.round(player.y + dir.y * CELL_SIZE);
      const wouldCollide = checkCollision(nextX, nextY, trailWithCurrent, allPlayers, player.id);
      
      if (wouldCollide) {
        return false; // Filter out directions that would cause collision
      }
      
      return true;
    });

    // If no valid directions (shouldn't happen, but safety check)
    if (validDirections.length === 0) {
      console.warn(`AI player ${player.id} has no valid directions!`);
      // Return current direction as fallback (will crash next turn)
      return player.direction;
    }

    const lookAhead = {
      easy: 1,
      medium: 3,
      hard: 5
    }[aiDifficulty];

    const scoredDirections = validDirections.map(dir => {
      let score = 0;
      let testX = player.x;
      let testY = player.y;

      for (let i = 0; i < lookAhead; i++) {
        testX = Math.round(testX + dir.x * CELL_SIZE);
        testY = Math.round(testY + dir.y * CELL_SIZE);

        // Use trail with current position for collision checking
        if (checkCollision(testX, testY, trailWithCurrent, allPlayers, player.id)) {
          score -= 1000; // Heavy penalty for collision
          break;
        }

        score += 10;

        if (aiDifficulty !== 'easy') {
          const centerX = gridSize / 2;
          const centerY = gridSize / 2;
          const distToCenter = Math.abs(testX - centerX) + Math.abs(testY - centerY);
          score -= distToCenter / 50;
        }

        if (aiDifficulty === 'hard') {
          const surroundingSpace = countSurroundingSpace(testX, testY, allPlayers, player.id);
          score += surroundingSpace * 2;
        }
      }

      return { direction: dir, score };
    });

    scoredDirections.sort((a, b) => b.score - a.score);

    // Only choose from directions with positive scores (no collisions)
    const safeDirections = scoredDirections.filter(d => d.score > -100);
    
    if (safeDirections.length === 0) {
      console.warn(`AI player ${player.id} all directions have collisions. Best score: ${scoredDirections[0]?.score}`);
      // All directions have collisions, return best of worst
      return scoredDirections[0].direction;
    }

    // For easy/medium, sometimes choose randomly from safe directions
    if (aiDifficulty === 'easy' && Math.random() < 0.3 && safeDirections.length > 1) {
      return safeDirections[Math.floor(Math.random() * safeDirections.length)].direction;
    }

    if (aiDifficulty === 'medium' && Math.random() < 0.15 && safeDirections.length > 1) {
      return safeDirections[1]?.direction || safeDirections[0].direction;
    }

    // Return best safe direction
    return safeDirections[0].direction;
  };

  useEffect(() => {
    if (gameState !== 'playing') return;

    gameLoopRef.current = setInterval(() => {
      setPlayers((prevPlayers) => {
        // Build a shared set of ALL occupied spaces on the board
        // IMPORTANT: We do NOT include current positions since players are LEAVING them this frame
        const occupiedSpaces = new Set<string>();
        
        // Add all trail positions from all players
        // Trails don't include current position, so this is all the "permanent" occupied cells
        for (const player of prevPlayers) {
          for (const [x, y] of player.trail) {
            occupiedSpaces.add(`${x},${y}`);
          }
        }

        // First pass: Calculate new positions for all players
        const newPositions = prevPlayers.map((player) => {
          if (!player.alive) return { player, newX: player.x, newY: player.y, newDirection: player.direction };

          let newDirection = player.direction;

          if (!player.isAI) {
            // Human player controls - use keyboard scheme
            const scheme = KEYBOARD_SCHEMES[player.controlSchemeIndex];
            if (scheme) {
              const { up, down, left, right } = scheme.keys;
              if (keysPressed.current[up] && !directionsEqual(player.direction, DIRECTIONS.DOWN)) {
                newDirection = DIRECTIONS.UP;
              } else if (keysPressed.current[down] && !directionsEqual(player.direction, DIRECTIONS.UP)) {
                newDirection = DIRECTIONS.DOWN;
              } else if (keysPressed.current[left] && !directionsEqual(player.direction, DIRECTIONS.RIGHT)) {
                newDirection = DIRECTIONS.LEFT;
              } else if (keysPressed.current[right] && !directionsEqual(player.direction, DIRECTIONS.LEFT)) {
                newDirection = DIRECTIONS.RIGHT;
              }
            }
          } else {
            newDirection = getAIMove(player, prevPlayers);
          }

          const newX = Math.round(player.x + newDirection.x * CELL_SIZE);
          const newY = Math.round(player.y + newDirection.y * CELL_SIZE);

          return { player, newX, newY, newDirection };
        });

        // Second pass: Check collisions using shared occupied spaces
        const updatedPlayers = newPositions.map(({ player, newX, newY, newDirection }) => {
          if (!player.alive) return player;

          // Check wall collision
          if (newX < 0 || newX >= gridSize || newY < 0 || newY >= gridSize) {
            console.log(`Player ${player.id} (${player.isAI ? 'AI' : 'HUMAN'}) crashed into wall at (${newX}, ${newY})`);
            return { ...player, alive: false };
          }

          // Check if this space is occupied
          const spaceKey = `${newX},${newY}`;
          if (occupiedSpaces.has(spaceKey)) {
            console.log(`Player ${player.id} (${player.isAI ? 'AI' : 'HUMAN'}) crashed at (${newX}, ${newY})`);
            return { ...player, alive: false };
          }

          // No collision - update player and add current position to trail
          const playerCurrentX = player.x;
          const playerCurrentY = player.y;
          return {
            ...player,
            x: newX,
            y: newY,
            direction: newDirection,
            trail: [...player.trail, [playerCurrentX, playerCurrentY]],
          };
        });

        const alivePlayers = updatedPlayers.filter((p) => p.alive);
        if (alivePlayers.length <= 1) {
          console.log(`Game ending. Alive players: ${alivePlayers.length}`, alivePlayers.map(p => `${p.id}(${p.isAI ? 'AI' : 'HUMAN'})`));
          if (gameLoopRef.current) {
            clearInterval(gameLoopRef.current);
          }
          setGameState('gameOver');
          if (alivePlayers.length === 1) {
            setWinner(alivePlayers[0]);
          }
        }

        return updatedPlayers;
      });
    }, SPEED);

    return () => {
      if (gameLoopRef.current) {
        clearInterval(gameLoopRef.current);
      }
    };
  }, [gameState, aiDifficulty, gridSize]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    // Update canvas size when gridSize changes
    canvas.width = gridSize;
    canvas.height = gridSize;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, gridSize, gridSize);

    ctx.strokeStyle = '#111';
    ctx.lineWidth = 1;
    const gridStep = Math.max(20, Math.floor(gridSize / 30)); // Responsive grid lines
    for (let i = 0; i <= gridSize; i += gridStep) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, gridSize);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(gridSize, i);
      ctx.stroke();
    }

    if (players.length === 0) return;

    players.forEach((player) => {
      ctx.fillStyle = player.color;
      
      player.trail.forEach(([x, y]) => {
        ctx.fillRect(x, y, CELL_SIZE, CELL_SIZE);
      });

      if (player.alive) {
        ctx.fillStyle = player.color;
        ctx.shadowBlur = 10;
        ctx.shadowColor = player.color;
        ctx.fillRect(player.x, player.y, CELL_SIZE, CELL_SIZE);
        ctx.shadowBlur = 0;
      }
    });
  }, [players, gridSize]);

  return (
    <div className="flex flex-col items-center justify-center min-h-screen bg-gray-900 p-2 sm:p-4">
      <div className="mb-2 sm:mb-4">
        <h1 className="text-2xl sm:text-4xl md:text-5xl font-bold text-cyan-400 mb-1 sm:mb-2 text-center">Meta Tron</h1>
        <p className="text-xs sm:text-sm text-gray-400 text-center">Lightcycle Arena</p>
      </div>

      <div className="relative w-full max-w-full flex justify-center">
        <canvas
          ref={canvasRef}
          width={gridSize}
          height={gridSize}
          className="border-2 sm:border-4 border-cyan-500 shadow-lg shadow-cyan-500/50 max-w-full h-auto"
          style={{
            maxWidth: '100%',
            maxHeight: 'calc(100vh - 200px)',
            width: `${gridSize}px`,
            height: `${gridSize}px`,
            touchAction: 'none',
            pointerEvents: 'none',
          }}
        />
        
        {gameState === 'setup' && (
          <div className="absolute inset-0 flex items-center justify-center bg-black/98 overflow-y-auto p-3 sm:p-4">
            <div className="bg-gray-900 rounded-lg border-2 border-gray-700 p-6 sm:p-8 max-w-2xl w-full">
              {/* Header */}
              <h1 className="text-4xl sm:text-5xl font-black text-white mb-2 text-center" style={{textShadow: '0 0 12px rgba(59, 130, 246, 1), 0 0 8px rgba(37, 99, 235, 0.8)'}}>🎮 TRON</h1>
              <p className="text-lg sm:text-xl text-white text-center mb-8 font-semibold" style={{textShadow: '0 0 10px rgba(59, 130, 246, 1), 0 0 6px rgba(37, 99, 235, 0.8)'}}>Lightcycle Arena</p>
              
              {/* Game Mode Section */}
              <div className="mb-8">
                <h2 className="text-white font-bold text-lg sm:text-xl mb-4" style={{textShadow: '0 0 8px rgba(59, 130, 246, 1)'}}>Game Mode</h2>
                <div className="flex gap-3 justify-center">
                  {['single', 'local'].map((mode) => (
                    <button
                      key={mode}
                      onClick={() => {
                        setGameMode(mode as 'single' | 'local');
                        setHumanPlayerCount(mode === 'local' ? 2 : 1);
                      }}
                      className={`px-6 sm:px-8 py-3 sm:py-4 rounded-lg font-bold text-base sm:text-lg transition-all ${
                        gameMode === mode 
                          ? 'bg-blue-600 text-white border-2 border-blue-400 ring-2 ring-blue-300 scale-105' 
                          : 'bg-zinc-800 text-zinc-300 border-2 border-zinc-700 hover:bg-zinc-700 hover:border-zinc-600'
                      }`}
                      style={gameMode === mode ? {
                        backgroundColor: '#2563eb',
                        color: 'white',
                        borderColor: '#3b82f6',
                      } : {
                        backgroundColor: '#27272a',
                        color: '#a1a1a1'
                      }}
                    >
                      {mode === 'single' ? '1P' : '2P+'}
                    </button>
                  ))}
                </div>
              </div>

              {/* Number of Players (Local Only) */}
              {gameMode === 'local' && (
                <div className="mb-8">
                  <h2 className="text-white font-bold text-lg sm:text-xl mb-4" style={{textShadow: '0 0 8px rgba(59, 130, 246, 1)'}}>How Many Players?</h2>
                  <div className="flex gap-2 justify-center flex-wrap">
                    {[1, 2, 3, 4].map((num) => (
                      <button
                        key={num}
                        onClick={() => setHumanPlayerCount(num)}
                        className={`px-6 py-4 rounded-lg font-bold text-base sm:text-lg transition-all ${
                          humanPlayerCount === num 
                            ? 'bg-green-600 text-white border-2 border-green-400 ring-2 ring-green-300 scale-105' 
                            : 'bg-zinc-800 text-zinc-300 border-2 border-zinc-700 hover:bg-zinc-700 hover:border-zinc-600'
                        }`}
                        style={humanPlayerCount === num ? {
                          backgroundColor: '#16a34a',
                          color: 'white',
                          borderColor: '#22c55e',
                        } : {
                          backgroundColor: '#27272a',
                          color: '#a1a1a1'
                        }}
                      >
                        {num}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Number of AI Opponents */}
              <div className="mb-8">
                <h2 className="text-white font-bold text-lg sm:text-xl mb-4" style={{textShadow: '0 0 8px rgba(59, 130, 246, 1)'}}>
                  {gameMode === 'local' ? 'AI Opponents' : 'Opponents'}
                </h2>
                <div className="flex gap-2 justify-center flex-wrap">
                  {gameMode === 'local' 
                    ? [0, 1, 2, 3, 4].slice(0, 5 - humanPlayerCount).map((num) => (
                          <button
                          key={num}
                          onClick={() => setAiCount(num)}
                          className={`px-6 py-4 rounded-lg font-bold text-base sm:text-lg transition-all ${
                            aiCount === num 
                              ? 'bg-orange-600 text-white border-2 border-orange-400 ring-2 ring-orange-300 scale-105' 
                              : 'bg-zinc-800 text-zinc-300 border-2 border-zinc-700 hover:bg-zinc-700 hover:border-zinc-600'
                          }`}
                          style={aiCount === num ? {
                            backgroundColor: '#ea580c',
                            color: 'white',
                            borderColor: '#fb923c',
                          } : {
                            backgroundColor: '#27272a',
                            color: '#a1a1a1'
                          }}
                        >
                          {num === 0 ? 'None' : num}
                        </button>
                      ))
                    : [1, 2, 3].map((num) => (
                        <button
                          key={num}
                          onClick={() => setAiCount(num)}
                          className={`px-6 py-4 rounded-lg font-bold text-base sm:text-lg transition-all ${
                            aiCount === num 
                              ? 'bg-orange-600 text-white border-2 border-orange-400 ring-2 ring-orange-300 scale-105' 
                              : 'bg-zinc-800 text-zinc-300 border-2 border-zinc-700 hover:bg-zinc-700 hover:border-zinc-600'
                          }`}
                        >
                          {num}
                        </button>
                      ))
                  }
                </div>
              </div>

              {/* AI Difficulty */}
              {(gameMode === 'single' || aiCount > 0) && (
                <div className="mb-8">
                  <h2 className="text-white font-bold text-lg sm:text-xl mb-4" style={{textShadow: '0 0 8px rgba(59, 130, 246, 1)'}}>Difficulty</h2>
                  <div className="flex gap-2 justify-center">
                    {(['easy', 'medium', 'hard'] as const).map(diff => (
                        <button
                        key={diff}
                        onClick={() => setAiDifficulty(diff)}
                        className={`px-6 py-4 rounded-lg font-bold text-base sm:text-lg capitalize transition-all ${
                          aiDifficulty === diff 
                            ? 'bg-purple-600 text-white border-2 border-purple-400 ring-2 ring-purple-300 scale-105' 
                            : 'bg-zinc-800 text-zinc-300 border-2 border-zinc-700 hover:bg-zinc-700 hover:border-zinc-600'
                        }`}
                        style={aiDifficulty === diff ? {
                          backgroundColor: '#9333ea',
                          color: 'white',
                          borderColor: '#c084fc',
                        } : {
                          backgroundColor: '#27272a',
                          color: '#a1a1a1'
                        }}
                      >
                        {diff}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Player Colors (Local Only) */}
              {gameMode === 'local' && (
                <div className="mb-8">
                  <h2 className="text-blue-300 font-black text-xl sm:text-2xl mb-4 drop-shadow-lg" style={{textShadow: '0 0 8px rgba(96, 165, 250, 0.6)'}}>Pick Your Colors</h2>
                  <div className="space-y-4">
                    {Array.from({ length: humanPlayerCount }).map((_, playerIdx) => (
                      <div key={playerIdx} className="flex items-center gap-3 bg-gray-800 p-4 rounded-lg border-2 border-gray-700">
                        <span className="text-white font-black text-base sm:text-lg min-w-32">Player {playerIdx + 1}</span>
                        <div className="flex gap-2">
                          {AVAILABLE_COLORS.map((color) => (
                            <button
                              key={color.hex}
                              onClick={() => {
                                const newColors = [...playerColors];
                                newColors[playerIdx] = color.hex;
                                setPlayerColors(newColors);
                              }}
                              className={`w-11 h-11 sm:w-14 sm:h-14 rounded-lg border-3 transition-all ${
                                playerColors[playerIdx] === color.hex
                                  ? 'border-white ring-2 ring-offset-2 ring-white scale-110 shadow-lg'
                                  : 'border-gray-400 hover:border-white shadow-md'
                              }`}
                              style={{ backgroundColor: color.hex }}
                              title={color.name}
                            />
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Start Button */}
              <button
                onClick={() => startGame()}
                className="w-full px-8 py-5 bg-gradient-to-b from-green-500 to-green-600 text-white rounded-lg font-bold text-xl sm:text-2xl border-2 border-green-400 hover:from-green-400 hover:to-green-500 active:from-green-700 active:to-green-800 transition-all transform hover:scale-105 active:scale-95"
                style={{
                  textShadow: '0 0 8px rgba(0, 0, 0, 0.5)',
                  backgroundColor: '#16a34a',
                  color: 'white',
                  borderColor: '#22c55e'
                }}
              >
                ▶ START GAME
              </button>
            </div>
          </div>
        )}

        {gameState === 'gameOver' && (
          <div className="absolute inset-0 flex items-center justify-center bg-black/90 overflow-y-auto">
            <div className="text-center p-4 sm:p-6 md:p-8 bg-gray-800 rounded-lg border-2 border-cyan-500 max-w-full w-full mx-2 sm:mx-4">
              <h2 className="text-2xl sm:text-3xl md:text-4xl text-white mb-3 sm:mb-4">Game Over!</h2>
              {winner ? (
                <div className="mb-4 sm:mb-6">
                  <div className="text-xl sm:text-2xl md:text-3xl mb-2" style={{ color: winner.color }}>
                    {winner.isAI 
                      ? `AI Player ${winner.id} Wins!` 
                      : winner.controlScheme === 'arrows'
                        ? 'Player 1 Wins!'
                        : 'Player 2 Wins!'}
                  </div>
                  {!winner.isAI && (
                    <div className="text-cyan-400 text-base sm:text-lg md:text-xl">Victory!</div>
                  )}
                  {winner.isAI && (
                    <div className="text-gray-400 text-sm sm:text-base">Better luck next time!</div>
                  )}
                </div>
              ) : (
                <div className="text-xl sm:text-2xl text-gray-400 mb-4 sm:mb-6">Draw!</div>
              )}
              <div className="flex gap-2 sm:gap-4 justify-center flex-wrap">
                <button
                  onClick={startGame}
                  className="px-4 sm:px-6 py-2 sm:py-3 bg-cyan-500 text-white rounded-lg hover:bg-cyan-600 transition-colors text-sm sm:text-base"
                >
                  Play Again
                </button>
                <button
                  onClick={() => setGameState('setup')}
                  className="px-4 sm:px-6 py-2 sm:py-3 bg-gray-700 text-white rounded-lg hover:bg-gray-600 transition-colors text-sm sm:text-base"
                >
                  Change Settings
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Key Mapping Screen for Local Multiplayer */}
        {gameState === 'keyMapping' && (
          <div className="absolute inset-0 flex items-center justify-center bg-black/90 overflow-y-auto">
            <div className="text-center p-4 sm:p-6 md:p-8 bg-gray-800 rounded-lg border-2 border-cyan-500 max-w-full w-full mx-2 sm:mx-4 md:max-w-2xl">
              <h2 className="text-xl sm:text-2xl md:text-3xl text-white mb-6 sm:mb-8">Learn Your Controls</h2>
              
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-6 mb-8">
                {[0, 1].map((playerIdx) => (
                  <div key={playerIdx} className="p-3 sm:p-4 bg-gray-700 rounded-lg border-2 border-gray-600">
                    <div 
                      className="text-lg sm:text-xl font-bold mb-3 sm:mb-4 p-2 rounded"
                      style={{ 
                        backgroundColor: playerColors[playerIdx],
                        color: playerColors[playerIdx] === '#ffff00' ? '#000' : '#fff'
                      }}
                    >
                      Player {playerIdx + 1}
                    </div>
                    
                    <div className="text-sm sm:text-base text-left space-y-2">
                      <div className="flex justify-between items-center">
                        <span className="text-gray-300">Move UP:</span>
                        <span className="bg-gray-900 px-3 py-1 rounded font-mono font-bold text-cyan-300">
                          {KEYBOARD_SCHEMES[playerIdx].keys.up.length > 1 ? KEYBOARD_SCHEMES[playerIdx].keys.up : KEYBOARD_SCHEMES[playerIdx].keys.up.toUpperCase()}
                        </span>
                      </div>
                      <div className="flex justify-between items-center">
                        <span className="text-gray-300">Move DOWN:</span>
                        <span className="bg-gray-900 px-3 py-1 rounded font-mono font-bold text-cyan-300">
                          {KEYBOARD_SCHEMES[playerIdx].keys.down.toUpperCase()}
                        </span>
                      </div>
                      <div className="flex justify-between items-center">
                        <span className="text-gray-300">Move LEFT:</span>
                        <span className="bg-gray-900 px-3 py-1 rounded font-mono font-bold text-cyan-300">
                          {KEYBOARD_SCHEMES[playerIdx].keys.left.toUpperCase()}
                        </span>
                      </div>
                      <div className="flex justify-between items-center">
                        <span className="text-gray-300">Move RIGHT:</span>
                        <span className="bg-gray-900 px-3 py-1 rounded font-mono font-bold text-cyan-300">
                          {KEYBOARD_SCHEMES[playerIdx].keys.right.toUpperCase()}
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              <div className="text-xs sm:text-sm text-gray-400 mb-6 p-3 bg-gray-700 rounded-lg border border-gray-600">
                <p className="font-bold text-cyan-300 mb-2">How to Play:</p>
                <p>Navigate your lightcycle around the arena without hitting any trails (yours or your opponents'). The longer you survive, the higher your score!</p>
              </div>

              <button
                onClick={() => setGameState('playing')}
                className="px-8 py-4 bg-cyan-500 text-white rounded-lg hover:bg-cyan-600 transition-colors text-lg font-bold"
              >
                Ready? Start Game!
              </button>
            </div>
          </div>
        )}

      </div>

      {gameState === 'playing' && (
        <>
          <div className="mt-2 sm:mt-4 flex gap-2 sm:gap-4 md:gap-6 flex-wrap justify-center">
            {players.map((player) => (
              <div key={player.id} className="text-center">
                <div style={{ color: player.color }} className="font-bold text-sm sm:text-base md:text-lg">
                  {player.isAI 
                    ? `AI ${player.id}` 
                    : isTouchDevice
                      ? `Player ${player.id + 1}`
                      : player.controlScheme === 'arrows' 
                        ? 'P1 (Arrows)' 
                        : 'P2 (WASD)'}
                </div>
                <div className={`text-xs sm:text-sm ${player.alive ? 'text-green-400' : 'text-red-400'}`}>
                  {player.alive ? 'Alive' : 'Crashed'}
                </div>
              </div>
            ))}
          </div>

          {/* Touch Controls for Mobile */}
          {isTouchDevice && gameState === 'playing' && (
            <div 
              className="mt-4 sm:mt-6 flex flex-col gap-4 items-center" 
              style={{ 
                pointerEvents: 'auto', 
                zIndex: 10,
                position: 'relative',
                touchAction: 'manipulation',
              }}
              onTouchStart={(e) => e.stopPropagation()}
              onTouchEnd={(e) => e.stopPropagation()}
            >
              {players
                .filter(p => !p.isAI)
                .map((player) => (
                  <div key={player.id} className="flex flex-col items-center gap-2">
                    <div className="text-xs text-gray-400 mb-1" style={{ color: player.color }}>
                      {players.filter(p => !p.isAI).length > 1 ? `Player ${player.id + 1}` : 'Controls'}
                    </div>
                    <div className="relative">
                      {/* D-Pad Layout */}
                      <div className="grid grid-cols-3 gap-1">
                        {/* Empty top-left */}
                        <div></div>
                        {/* Up */}
                        <button
                          type="button"
                          onTouchStart={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            handleTouchDirection(DIRECTIONS.UP, player.id);
                          }}
                          onTouchEnd={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                          }}
                          onMouseDown={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            handleTouchDirection(DIRECTIONS.UP, player.id);
                          }}
                          onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            handleTouchDirection(DIRECTIONS.UP, player.id);
                          }}
                          className="bg-gray-700 hover:bg-cyan-600 active:bg-cyan-500 text-white rounded-lg p-3 sm:p-4 select-none cursor-pointer"
                          style={{ 
                            minWidth: '60px', 
                            minHeight: '60px', 
                            fontSize: '24px',
                            pointerEvents: 'auto',
                            touchAction: 'manipulation',
                            WebkitTapHighlightColor: 'transparent',
                            userSelect: 'none',
                            WebkitUserSelect: 'none',
                            WebkitTouchCallout: 'none',
                          }}
                          aria-label="Up"
                        >
                          ↑
                        </button>
                        {/* Empty top-right */}
                        <div></div>
                        
                        {/* Left */}
                        <button
                          type="button"
                          onTouchStart={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            handleTouchDirection(DIRECTIONS.LEFT, player.id);
                          }}
                          onTouchEnd={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                          }}
                          onMouseDown={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            handleTouchDirection(DIRECTIONS.LEFT, player.id);
                          }}
                          onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            handleTouchDirection(DIRECTIONS.LEFT, player.id);
                          }}
                          className="bg-gray-700 hover:bg-cyan-600 active:bg-cyan-500 text-white rounded-lg p-3 sm:p-4 select-none cursor-pointer"
                          style={{ 
                            minWidth: '60px', 
                            minHeight: '60px', 
                            fontSize: '24px',
                            pointerEvents: 'auto',
                            touchAction: 'manipulation',
                            WebkitTapHighlightColor: 'transparent',
                            userSelect: 'none',
                            WebkitUserSelect: 'none',
                            WebkitTouchCallout: 'none',
                          }}
                          aria-label="Left"
                        >
                          ←
                        </button>
                        {/* Center (empty) */}
                        <div className="bg-gray-800 rounded-lg p-3 sm:p-4" style={{ minWidth: '50px', minHeight: '50px' }}></div>
                        {/* Right */}
                        <button
                          type="button"
                          onTouchStart={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            handleTouchDirection(DIRECTIONS.RIGHT, player.id);
                          }}
                          onTouchEnd={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                          }}
                          onMouseDown={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            handleTouchDirection(DIRECTIONS.RIGHT, player.id);
                          }}
                          onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            handleTouchDirection(DIRECTIONS.RIGHT, player.id);
                          }}
                          className="bg-gray-700 hover:bg-cyan-600 active:bg-cyan-500 text-white rounded-lg p-3 sm:p-4 select-none cursor-pointer"
                          style={{ 
                            minWidth: '60px', 
                            minHeight: '60px', 
                            fontSize: '24px',
                            pointerEvents: 'auto',
                            touchAction: 'manipulation',
                            WebkitTapHighlightColor: 'transparent',
                            userSelect: 'none',
                            WebkitUserSelect: 'none',
                            WebkitTouchCallout: 'none',
                          }}
                          aria-label="Right"
                        >
                          →
                        </button>
                        
                        {/* Empty bottom-left */}
                        <div></div>
                        {/* Down */}
                        <button
                          type="button"
                          onTouchStart={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            handleTouchDirection(DIRECTIONS.DOWN, player.id);
                          }}
                          onTouchEnd={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                          }}
                          onMouseDown={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            handleTouchDirection(DIRECTIONS.DOWN, player.id);
                          }}
                          onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            handleTouchDirection(DIRECTIONS.DOWN, player.id);
                          }}
                          className="bg-gray-700 hover:bg-cyan-600 active:bg-cyan-500 text-white rounded-lg p-3 sm:p-4 select-none cursor-pointer"
                          style={{ 
                            minWidth: '60px', 
                            minHeight: '60px', 
                            fontSize: '24px',
                            pointerEvents: 'auto',
                            touchAction: 'manipulation',
                            WebkitTapHighlightColor: 'transparent',
                            userSelect: 'none',
                            WebkitUserSelect: 'none',
                            WebkitTouchCallout: 'none',
                          }}
                          aria-label="Down"
                        >
                          ↓
                        </button>
                        {/* Empty bottom-right */}
                        <div></div>
                      </div>
                    </div>
                  </div>
                ))}
            </div>
          )}
        </>
      )}
    </div>
  );
};

export default BMTronGame;
