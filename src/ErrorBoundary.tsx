import { Component, type ReactNode } from 'react';
import { ShieldAlert, RotateCcw } from 'lucide-react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error?.message || 'An unexpected error occurred.',
    };
  }

  componentDidCatch(error: Error) {
    console.error('TIME PASS ErrorBoundary caught:', error);
  }

  render() {
    if (this.state.hasError) {
      let friendly = 'Something went wrong while syncing with Firebase.';
      try {
        const parsed = JSON.parse(this.state.message) as { error?: string; operationType?: string; path?: string };
        if (parsed.error) {
          friendly = `Database error (${parsed.operationType ?? 'operation'} at ${parsed.path ?? 'unknown'}): ${parsed.error}`;
        }
      } catch {
        friendly = this.state.message;
      }

      return (
        <div className="min-h-[100dvh] bg-[#080B12] text-[#F2F5FB] flex items-center justify-center p-6">
          <div className="w-full max-w-md bg-[#0E131D] border border-white/[0.1] rounded-2xl p-6 text-center space-y-4">
            <span className="mx-auto w-12 h-12 rounded-2xl bg-red-500/15 flex items-center justify-center text-red-400">
              <ShieldAlert className="w-6 h-6" />
            </span>
            <h1 className="font-display font-bold text-lg text-white">Unable to load TIME PASS</h1>
            <p className="text-xs text-[#9BA5B7] leading-relaxed break-words">{friendly}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center gap-2 px-5 h-10 rounded-xl bg-[#3987FF] hover:bg-[#5398FF] text-xs font-semibold text-white transition-colors"
            >
              <RotateCcw className="w-4 h-4" /> Reload app
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
