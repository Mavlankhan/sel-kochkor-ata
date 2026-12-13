import { Component, type ReactNode } from 'react'

/** One failing screen shows its message instead of taking the whole site down. */
export class ErrorBoundary extends Component<{ children: ReactNode; label: string }, { error: string | null }> {
  state = { error: null as string | null }

  static getDerivedStateFromError(e: unknown) {
    return { error: String(e) }
  }

  render() {
    if (this.state.error) {
      return (
        <p className="status" role="alert">
          {this.props.label}: {this.state.error}
        </p>
      )
    }
    return this.props.children
  }
}
