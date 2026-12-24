import React from 'react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error?.message || 'Ocorreu um erro inesperado.' };
  }

  componentDidCatch(error: Error) {
    console.error('Vortex Code ErrorBoundary:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen flex-col items-center justify-center bg-[#0F1012] p-6 text-center text-[#F2F3F5]">
          <h1 className="font-display text-xl font-semibold">Algo deu errado no Vortex Code</h1>
          <p className="mt-2 max-w-md text-xs text-[#9AA2AE]">{this.state.message}</p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-5 rounded-lg bg-[#E53935] px-4 py-2 text-sm font-medium text-white hover:bg-[#DC2626]"
          >
            Recarregar aplicativo
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
