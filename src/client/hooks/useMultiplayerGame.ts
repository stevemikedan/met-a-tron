import { useState, useEffect, useCallback, useRef } from 'react';
import { PlayerState, GameState, Direction } from '../../shared/types/api';
import { useRealtime } from './useRealtime';

const SPEED = 80;

export const useMultiplayerGame = (postId: string | null, currentUsername: string | null) => {
  const [gameState, setGameState] = useState<GameState | null>(null);
  const [players, setPlayers] = useState<PlayerState[]>([]);
  const [gameActive, setGameActive] = useState(false);
  const [winner, setWinner] = useState<PlayerState | null>(null);
  const [isConnected, setIsConnected] = useState(false);
  const gameLoopRef = useRef<NodeJS.Timeout | null>(null);
  const pendingInputRef = useRef<Direction | null>(null);
  const postIdRef = useRef(postId);

  // Keep postId ref in sync
  useEffect(() => {
    postIdRef.current = postId;
  }, [postId]);

  // Fetch initial game state
  const fetchGameState = useCallback(async () => {
    if (!postIdRef.current) return;
    try {
      const response = await fetch('/api/game/state');
      if (response.ok) {
        const state: GameState = await response.json();
        setGameState(state);
        setPlayers(Object.values(state.players));
        setGameActive(state.gameActive);
      }
    } catch (error) {
      console.error('Failed to fetch game state:', error);
    }
  }, []);

  // Start game loop
  const startGameLoop = useCallback(() => {
    if (gameLoopRef.current) {
      clearInterval(gameLoopRef.current);
    }

    gameLoopRef.current = setInterval(async () => {
      if (postIdRef.current) {
        try {
          const response = await fetch('/api/game/state');
          if (response.ok) {
            const state: GameState = await response.json();
            setPlayers(Object.values(state.players));
            if (!state.gameActive && gameLoopRef.current) {
              clearInterval(gameLoopRef.current);
              gameLoopRef.current = null;
            }
          }
        } catch (error) {
          console.error('Failed to sync game state:', error);
        }
      }
    }, SPEED * 2);
  }, []);

  // Handle realtime messages
  const handleRealtimeMessage = useCallback((message: any) => {
    switch (message.type) {
      case 'game-state':
        setPlayers(message.players || []);
        break;
      case 'player-joined':
        // Just let polling sync the state
        break;
      case 'player-crashed':
        setPlayers(prev => 
          prev.map(p => p.id === message.playerId ? { ...p, alive: false } : p)
        );
        break;
      case 'game-start':
        setPlayers(message.players || []);
        setGameActive(true);
        setWinner(null);
        startGameLoop();
        break;
      case 'game-over':
        setGameActive(false);
        setWinner(message.winner || null);
        if (gameLoopRef.current) {
          clearInterval(gameLoopRef.current);
          gameLoopRef.current = null;
        }
        break;
    }
  }, [startGameLoop]);

  // Connect to realtime
  const { connected } = useRealtime(postId, handleRealtimeMessage);
  
  useEffect(() => {
    setIsConnected(connected);
  }, [connected]);

  // Fetch game state on mount and when postId changes
  useEffect(() => {
    if (postId) {
      fetchGameState();
    }
  }, [postId, fetchGameState]);

  // Join game
  const joinGame = useCallback(async () => {
    if (!postIdRef.current || !currentUsername) return false;
    try {
      const response = await fetch('/api/game/join', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
      });
      if (response.ok) {
        const data = await response.json();
        setGameState(data.gameState);
        setPlayers(Object.values(data.gameState.players));
        return true;
      }
    } catch (error) {
      console.error('Failed to join game:', error);
    }
    return false;
  }, [currentUsername]);

  // Start game
  const startGame = useCallback(async () => {
    if (!postIdRef.current) return false;
    try {
      const response = await fetch('/api/game/start', {
        method: 'POST',
      });
      return response.ok;
    } catch (error) {
      console.error('Failed to start game:', error);
      return false;
    }
  }, []);

  // Send player input
  const sendInput = useCallback(async (direction: Direction) => {
    if (!postIdRef.current) return;
    
    pendingInputRef.current = direction;
    
    try {
      await fetch('/api/game/move', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ direction }),
      });
    } catch (error) {
      console.error('Failed to send input:', error);
    }
  }, []);

  // Leave game
  const leaveGame = useCallback(async () => {
    if (!postIdRef.current) return;
    try {
      await fetch('/api/game/leave', {
        method: 'POST',
      });
      if (gameLoopRef.current) {
        clearInterval(gameLoopRef.current);
      }
      setGameActive(false);
      setPlayers([]);
      setGameState(null);
    } catch (error) {
      console.error('Failed to leave game:', error);
    }
  }, []);

  useEffect(() => {
    return () => {
      if (gameLoopRef.current) {
        clearInterval(gameLoopRef.current);
      }
    };
  }, []);

  return {
    players,
    gameActive,
    winner,
    isConnected,
    gameState,
    joinGame,
    startGame,
    sendInput,
    leaveGame,
    fetchGameState,
  };
};
