import { Component } from 'react'
import { logError } from '../utils/logger'

export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props)
    this.state = { error: null, info: null }
  }

  componentDidCatch(error, info) {
    this.setState({ error, info })
    logError('ErrorBoundary', error, { componentStack: info?.componentStack?.slice(0, 500) })
  }

  render() {
    if (this.state.error) {
      return (
        <div className="p-6">
          <div className="card border-danger/20 bg-danger/[0.04]">
            <div className="text-[13px] font-medium text-danger/80 mb-2">Dashboard Error</div>
            <div className="font-mono text-[11px] text-danger/60 mb-3 whitespace-pre-wrap break-all">
              {this.state.error?.message || String(this.state.error)}
            </div>
            <div className="font-mono text-[10px] text-white/20 whitespace-pre-wrap break-all max-h-40 overflow-y-auto">
              {this.state.info?.componentStack}
            </div>
            <button
              className="btn-secondary mt-4 text-[12px]"
              onClick={() => {
                localStorage.removeItem('dashboard_layout')
                this.setState({ error: null, info: null })
              }}
            >
              Clear layout cache and retry
            </button>
          </div>
        </div>
      )
    }
    return this.props.children
  }
}
