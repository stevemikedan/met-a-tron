import { useEffect, useRef, useState } from 'react';
import {
  GameStateMessage,
  PlayerJoinedMessage,
  PlayerCrashedMessage,
  GameOverMessage,
  GameStartMessage,
} from '../../shared/types/api';

type RealtimeMessage = 
  | GameStateMessage 
  | PlayerJoinedMessage 
  | PlayerCrashedMessage 
  | GameOverMessage 
  | GameStartMessage;

export const useRealtime = (
  postId: string | null,
  onMessage: (message: RealtimeMessage) => void
) => {
  const [connected, setConnected] = useState(false);
  const connectionRef = useRef<any>(null);
  const onMessageRef = useRef(onMessage);

  // Keep onMessage ref in sync
  useEffect(() => {
    onMessageRef.current = onMessage;
  }, [onMessage]);

  useEffect(() => {
    if (!postId) return;

    // Try to use Realtime API if available, otherwise fall back to polling
    const connect = async () => {
      try {
        // Check if connectRealtime exists in the Devvit client API
        // Using a safe check to avoid build-time errors
        const devvitClient = await import('@devvit/web/client').catch(() => null);
        
        if (!devvitClient || typeof (devvitClient as any).connectRealtime !== 'function') {
          console.warn('Realtime API not available, using polling fallback');
          setConnected(false);
          return;
        }

        const connectRealtime = (devvitClient as any).connectRealtime;
        const channel = `game-${postId}`;
        
        const connection = await connectRealtime({
          channel,
          onConnect: () => {
            console.log(`Connected to realtime channel: ${channel}`);
            setConnected(true);
          },
          onDisconnect: () => {
            console.log(`Disconnected from realtime channel: ${channel}`);
            setConnected(false);
          },
          onMessage: (data: RealtimeMessage) => {
            onMessageRef.current(data);
          },
        });

        connectionRef.current = connection;
      } catch (error) {
        console.warn('Realtime connection failed, using polling fallback:', error);
        setConnected(false);
        // App continues to work with polling via fetchGameState
      }
    };

    connect();

    return () => {
      if (connectionRef.current) {
        try {
          if (typeof connectionRef.current.disconnect === 'function') {
            connectionRef.current.disconnect();
          }
        } catch (error) {
          // Ignore disconnect errors
        }
      }
    };
  }, [postId]);

  return { connected };
};
