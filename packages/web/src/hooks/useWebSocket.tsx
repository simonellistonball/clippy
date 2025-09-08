import { createContext, useContext, useEffect, useRef } from 'react';
import type { ReactNode } from 'react';
import { useAppStore } from '../stores/app';

interface WebSocketContextType {
  socket: WebSocket | null;
  send: (message: any) => void;
  subscribe: (topic: string) => void;
  unsubscribe: (topic: string) => void;
}

const WebSocketContext = createContext<WebSocketContextType | null>(null);

export function useWebSocket() {
  return useContext(WebSocketContext);
}

interface WebSocketProviderProps {
  children: ReactNode;
}

export function WebSocketProvider({ children }: WebSocketProviderProps) {
  const { setWsConnected } = useAppStore();
  const socketRef = useRef<WebSocket | null>(null);
  const reconnectTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const subscriptionsRef = useRef<Set<string>>(new Set());

  const connect = () => {
    const WS_URL = import.meta.env.VITE_WS_URL || 'http://localhost:3000';
    const wsUrl = WS_URL.replace('http', 'ws') + '/ws';
    
    try {
      const socket = new WebSocket(wsUrl);
      socketRef.current = socket;

      socket.onopen = () => {
        console.log('WebSocket connected');
        setWsConnected(true);
        
        // Resubscribe to topics
        subscriptionsRef.current.forEach((topic) => {
          socket.send(JSON.stringify({
            type: 'subscribe',
            topic
          }));
        });
      };

      socket.onclose = () => {
        console.log('WebSocket disconnected');
        setWsConnected(false);
        socketRef.current = null;
        
        // Attempt to reconnect after 3 seconds
        reconnectTimeoutRef.current = setTimeout(() => {
          console.log('Attempting to reconnect WebSocket...');
          connect();
        }, 3000);
      };

      socket.onerror = (error) => {
        console.error('WebSocket error:', error);
        setWsConnected(false);
      };

      socket.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          console.log('WebSocket message:', data);
          
          // Handle different message types
          switch (data.type) {
            case 'connected':
              console.log('WebSocket connection confirmed');
              break;
            case 'update':
              // Handle real-time updates
              console.log('Entity updated:', data);
              break;
            case 'progress':
              // Handle job progress updates
              console.log('Job progress:', data);
              break;
            case 'error':
              console.error('WebSocket error message:', data);
              break;
            default:
              console.log('Unknown message type:', data.type);
          }
        } catch (error) {
          console.error('Failed to parse WebSocket message:', error);
        }
      };
    } catch (error) {
      console.error('Failed to create WebSocket connection:', error);
      setWsConnected(false);
    }
  };

  useEffect(() => {
    connect();

    return () => {
      if (reconnectTimeoutRef.current) {
        clearTimeout(reconnectTimeoutRef.current);
      }
      if (socketRef.current) {
        socketRef.current.close();
      }
    };
  }, [setWsConnected]);

  const send = (message: any) => {
    if (socketRef.current && socketRef.current.readyState === WebSocket.OPEN) {
      socketRef.current.send(JSON.stringify(message));
    }
  };

  const subscribe = (topic: string) => {
    subscriptionsRef.current.add(topic);
    send({
      type: 'subscribe',
      topic
    });
  };

  const unsubscribe = (topic: string) => {
    subscriptionsRef.current.delete(topic);
    send({
      type: 'unsubscribe',
      topic
    });
  };

  const contextValue: WebSocketContextType = {
    socket: socketRef.current,
    send,
    subscribe,
    unsubscribe,
  };

  return (
    <WebSocketContext.Provider value={contextValue}>
      {children}
    </WebSocketContext.Provider>
  );
}