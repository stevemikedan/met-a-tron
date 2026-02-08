import React, { useEffect, useRef, useState } from 'react';
import { useMultiplayerGame } from './hooks/useMultiplayerGame';
import { Direction } from '../shared/types/api';

const BASE_GRID_SIZE = 600;
const CELL_SIZE = 8;

const getGridSize = (): number => {
  if (typeof window === 'undefined') return BASE_GRID_SIZE;
  
  const viewportWidth = window.innerWidth;
  const viewportHeight = window.innerHeight;
  
  const padding = 32;
  const titleHeight = 120;
  const statusHeight = 80;
  
  const availableWidth = viewportWidth - padding;
  const availableHeight = viewportHeight - padding - titleHeight - statusHeight;
  
  const maxSize = Math.min(availableWidth, availableHeight);
  const gridSize = Math.max(300, Math.min(maxSize, BASE_GRID_SIZE));
  
  return Math.floor(gridSize / CELL_SIZE) * CELL_SIZE;
};

const MultiplayerTronGame = () => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [postId, setPostId] = useState<string | null>(null);
  const [username, setUsername] = useState<string | null>(null);
  const [gridSize, setGridSize] = useState(getGridSize());
  const [isTouchDevice, setIsTouchDevice] = useState(false);
  const keysPressed = useRef<Record<string, boolean>>({});

  // Initialize
  useEffect(() => {
    const init = async () => {
      try {
        const response = await fetch('/api/init');
        if (response.ok) {
          const data = await response.json();
          setPostId(data.postId);
          setUsername(data.username);
        } else {
          console.error('Init response not OK:', response.status);
        }
      } catch (error) {
        console.error('Failed to initialize:', error);
      }
    };
    init();

    // Detect touch device
    setIsTouchDevice('ontouchstart' in window || navigator.maxTouchPoints > 0);

    // Handle window resize
    const handleResize = () => {
      setGridSize(getGridSize());
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const {
    players,
    gameActive,
    winner,
    isConnected,
    gameState,
    joinGame,
    startGame,
    sendInput,
    leaveGame,
  } = useMultiplayerGame(postId, username);

  // Don't render full UI until we have postId (prevents errors)
  if (!postId) {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen bg-gray-900 p-4">
        <div className="text-cyan-400 text-xl">Loading...</div>
      </div>
    );
  }

  // Keyboard input handling
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      keysPressed.current[e.key] = true;
      
      if (gameActive && username) {
        let direction: Direction | null = null;
        
        if (e.key === 'ArrowUp') direction = 'UP';
        else if (e.key === 'ArrowDown') direction = 'DOWN';
        else if (e.key === 'ArrowLeft') direction = 'LEFT';
        else if (e.key === 'ArrowRight') direction = 'RIGHT';
        
        if (direction) {
          e.preventDefault();
          sendInput(direction);
        }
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
  }, [gameActive, username, sendInput]); // sendInput is stable since it only depends on postId

  // Game loop - send inputs periodically
  useEffect(() => {
    if (!gameActive) return;

    const interval = setInterval(() => {
      if (!username) return;

      // Check for arrow keys
      let direction: Direction | null = null;
      if (keysPressed.current['ArrowUp']) direction = 'UP';
      else if (keysPressed.current['ArrowDown']) direction = 'DOWN';
      else if (keysPressed.current['ArrowLeft']) direction = 'LEFT';
      else if (keysPressed.current['ArrowRight']) direction = 'RIGHT';

      if (direction) {
        sendInput(direction);
      }
    }, 80); // Match SPEED constant

    return () => clearInterval(interval);
  }, [gameActive, username, sendInput]);

  // Canvas rendering
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    canvas.width = gridSize;
    canvas.height = gridSize;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, gridSize, gridSize);

    ctx.strokeStyle = '#111';
    ctx.lineWidth = 1;
    const gridStep = Math.max(20, Math.floor(gridSize / 30));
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

  const handleJoinGame = async () => {
    const joined = await joinGame();
    if (!joined) {
      alert('Failed to join game. Please try again.');
    }
  };

  const handleStartGame = async () => {
    const started = await startGame();
    if (!started) {
      alert('Failed to start game. Need at least 2 players.');
    }
  };

  const handleTouchDirection = (direction: Direction) => {
    if (gameActive && username) {
      sendInput(direction);
    }
  };

  const currentPlayer = players.find(p => p.username === username);
  const otherPlayers = players.filter(p => p.username !== username);
  const canStart = players.length >= 2 && !gameActive && currentPlayer;

  return (
    <div className="flex flex-col items-center justify-center min-h-screen bg-gray-900 p-2 sm:p-4">
      <div className="mb-2 sm:mb-4">
        <h1 className="text-2xl sm:text-4xl md:text-5xl font-bold text-cyan-400 mb-1 sm:mb-2 text-center">Meta Tron</h1>
        <p className="text-xs sm:text-sm text-gray-400 text-center">Multiplayer Lightcycle Arena</p>
        {!isConnected && (
          <p className="text-xs text-yellow-400 text-center mt-1">Connecting...</p>
        )}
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
        
        {/* Lobby Screen */}
        {!gameActive && !winner && (
          <div className="absolute inset-0 flex items-center justify-center bg-black/90 overflow-y-auto">
            <div className="text-center p-4 sm:p-6 md:p-8 bg-gray-800 rounded-lg border-2 border-cyan-500 max-w-full w-full mx-2 sm:mx-4 md:max-w-2xl">
              <h2 className="text-xl sm:text-2xl md:text-3xl text-white mb-4 sm:mb-6">Game Lobby</h2>
              
              {!currentPlayer ? (
                <div>
                  <p className="text-gray-400 mb-4">Join the game to play!</p>
                  <button
                    onClick={handleJoinGame}
                    className="px-8 py-4 bg-cyan-500 text-white rounded-lg hover:bg-cyan-600 transition-colors text-xl font-bold"
                  >
                    Join Game
                  </button>
                </div>
              ) : (
                <div>
                  <div className="mb-4">
                    <h3 className="text-cyan-400 mb-2">Players ({players.length}/4)</h3>
                    <div className="space-y-2">
                      {players.map((player) => (
                        <div
                          key={player.id}
                          className="flex items-center justify-center gap-2"
                          style={{ color: player.color }}
                        >
                          <span className="font-bold">{player.username}</span>
                          {player.username === username && <span className="text-xs">(You)</span>}
                        </div>
                      ))}
                    </div>
                  </div>

                  {canStart && (
                    <button
                      onClick={handleStartGame}
                      className="px-8 py-4 bg-cyan-500 text-white rounded-lg hover:bg-cyan-600 transition-colors text-xl font-bold"
                    >
                      Start Game
                    </button>
                  )}

                  {!canStart && (
                    <p className="text-gray-400">
                      {players.length < 2 ? 'Waiting for more players...' : 'Waiting for host to start...'}
                    </p>
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Game Over Screen */}
        {winner && (
          <div className="absolute inset-0 flex items-center justify-center bg-black/90 overflow-y-auto">
            <div className="text-center p-4 sm:p-6 md:p-8 bg-gray-800 rounded-lg border-2 border-cyan-500 max-w-full w-full mx-2 sm:mx-4">
              <h2 className="text-2xl sm:text-3xl md:text-4xl text-white mb-3 sm:mb-4">Game Over!</h2>
              {winner ? (
                <div className="mb-4 sm:mb-6">
                  <div className="text-xl sm:text-2xl md:text-3xl mb-2" style={{ color: winner.color }}>
                    {winner.username} Wins!
                  </div>
                  {winner.username === username && (
                    <div className="text-cyan-400 text-base sm:text-lg md:text-xl">Victory!</div>
                  )}
                </div>
              ) : (
                <div className="text-xl sm:text-2xl text-gray-400 mb-4 sm:mb-6">Draw!</div>
              )}
              <div className="flex gap-2 sm:gap-4 justify-center flex-wrap">
                <button
                  onClick={handleJoinGame}
                  className="px-4 sm:px-6 py-2 sm:py-3 bg-cyan-500 text-white rounded-lg hover:bg-cyan-600 transition-colors text-sm sm:text-base"
                >
                  Play Again
                </button>
                <button
                  onClick={leaveGame}
                  className="px-4 sm:px-6 py-2 sm:py-3 bg-gray-700 text-white rounded-lg hover:bg-gray-600 transition-colors text-sm sm:text-base"
                >
                  Leave Game
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Player Status */}
      {gameActive && (
        <div className="mt-2 sm:mt-4 flex gap-2 sm:gap-4 md:gap-6 flex-wrap justify-center">
          {players.map((player) => (
            <div key={player.id} className="text-center">
              <div style={{ color: player.color }} className="font-bold text-sm sm:text-base md:text-lg">
                {player.username === username ? `${player.username} (You)` : player.username}
              </div>
              <div className={`text-xs sm:text-sm ${player.alive ? 'text-green-400' : 'text-red-400'}`}>
                {player.alive ? 'Alive' : 'Crashed'}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Touch Controls for Mobile */}
      {isTouchDevice && gameActive && (
        <div className="mt-4 sm:mt-6 flex flex-col gap-4 items-center" style={{ pointerEvents: 'auto', zIndex: 10 }}>
          <div className="text-xs text-gray-400 mb-1">Controls</div>
          <div className="relative">
            <div className="grid grid-cols-3 gap-1">
              <div></div>
              <button
                type="button"
                onTouchStart={(e) => {
                  e.preventDefault();
                  handleTouchDirection('UP');
                }}
                className="bg-gray-700 hover:bg-cyan-600 active:bg-cyan-500 text-white rounded-lg p-3 sm:p-4 select-none cursor-pointer"
                style={{ minWidth: '60px', minHeight: '60px', fontSize: '24px' }}
              >
                ↑
              </button>
              <div></div>
              
              <button
                type="button"
                onTouchStart={(e) => {
                  e.preventDefault();
                  handleTouchDirection('LEFT');
                }}
                className="bg-gray-700 hover:bg-cyan-600 active:bg-cyan-500 text-white rounded-lg p-3 sm:p-4 select-none cursor-pointer"
                style={{ minWidth: '60px', minHeight: '60px', fontSize: '24px' }}
              >
                ←
              </button>
              <div className="bg-gray-800 rounded-lg p-3 sm:p-4" style={{ minWidth: '60px', minHeight: '60px' }}></div>
              <button
                type="button"
                onTouchStart={(e) => {
                  e.preventDefault();
                  handleTouchDirection('RIGHT');
                }}
                className="bg-gray-700 hover:bg-cyan-600 active:bg-cyan-500 text-white rounded-lg p-3 sm:p-4 select-none cursor-pointer"
                style={{ minWidth: '60px', minHeight: '60px', fontSize: '24px' }}
              >
                →
              </button>
              
              <div></div>
              <button
                type="button"
                onTouchStart={(e) => {
                  e.preventDefault();
                  handleTouchDirection('DOWN');
                }}
                className="bg-gray-700 hover:bg-cyan-600 active:bg-cyan-500 text-white rounded-lg p-3 sm:p-4 select-none cursor-pointer"
                style={{ minWidth: '60px', minHeight: '60px', fontSize: '24px' }}
              >
                ↓
              </button>
              <div></div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default MultiplayerTronGame;
