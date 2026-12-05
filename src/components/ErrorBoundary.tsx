import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = {
    hasError: false,
    message: '',
  };

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error.message || 'Terjadi kendala yang tidak terduga.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('App ErrorBoundary caught:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="mx-auto grid min-h-screen max-w-[540px] place-items-center p-4 text-center">
          <div className="ac-card w-full space-y-3 p-6">
            <p className="ac-brand">Fun Qur’an</p>
            <h2 className="text-xl font-extrabold text-[#e5484d]">Terjadi Kendala</h2>
            <p className="text-sm font-bold opacity-80">
              Maaf, aplikasi mengalami kesalahan saat memproses data. Silakan muat ulang halaman.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="ac-btn w-full"
            >
              Muat Ulang Aplikasi
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
