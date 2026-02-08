import React, { Component, ErrorInfo, ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    error: null,
  };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Uncaught error:', error, errorInfo);
  }

  public render() {
    if (this.state.hasError) {
      return (
        <div style={{ 
          display: 'flex', 
          flexDirection: 'column', 
          alignItems: 'center', 
          justifyContent: 'center', 
          minHeight: '100vh', 
          backgroundColor: '#111827', 
          padding: '16px'
        }}>
          <h1 style={{ fontSize: '24px', color: '#f87171', marginBottom: '16px' }}>Something went wrong</h1>
          <p style={{ color: '#9ca3af', marginBottom: '16px', wordBreak: 'break-all' }}>{this.state.error?.message}</p>
          <pre style={{ color: '#d4d4d8', backgroundColor: '#27272a', padding: '12px', borderRadius: '8px', overflow: 'auto', maxHeight: '300px', maxWidth: '90vw' }}>
            {this.state.error?.stack}
          </pre>
          <button
            onClick={() => window.location.reload()}
            style={{ 
              padding: '8px 16px', 
              backgroundColor: '#06b6d4', 
              color: 'white', 
              borderRadius: '8px',
              border: 'none',
              cursor: 'pointer',
              marginTop: '16px'
            }}
          >
            Reload Page
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}

export default ErrorBoundary;
