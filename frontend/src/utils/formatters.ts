export function formatBytes(bytes: number, decimals: number = 2): string {
  if (!bytes || bytes === 0) return '0 B';
  const k = 1024;
  const dm = decimals < 0 ? 0 : decimals;
  const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(dm))} ${sizes[i]}`;
}

export function formatDateTime(dateStr?: string | null): string {
  if (!dateStr) return '\u2014';
  try {
    const d = new Date(dateStr);
    return d.toLocaleString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  } catch {
    return dateStr;
  }
}

export function formatDuration(seconds?: number | null): string {
  if (seconds === undefined || seconds === null) return '\u2014';
  if (seconds < 1) return `${Math.round(seconds * 1000)}ms`;
  if (seconds < 60) return `${seconds.toFixed(1)}s`;
  const mins = Math.floor(seconds / 60);
  const remSecs = Math.round(seconds % 60);
  return `${mins}m ${remSecs}s`;
}

export function getStatusTheme(status?: string): {
  bg: string;
  text: string;
  border: string;
  dot: string;
} {
  const s = (status || '').toLowerCase();
  switch (s) {
    case 'completed':
    case 'success':
    case 'healthy':
    case 'connected':
      return {
        bg: 'bg-[#789575]/20',
        text: 'text-[#283B26]',
        border: 'border-[#789575]',
        dot: 'bg-[#547054]',
      };
    case 'running':
    case 'processing':
    case 'validating':
      return {
        bg: 'bg-[#C9DCD6]',
        text: 'text-[#1E473E]',
        border: 'border-[#5E9180]',
        dot: 'bg-[#2C6B5C] animate-pulse',
      };
    case 'queued':
    case 'pending':
    case 'uploaded':
      return {
        bg: 'bg-[#E5E8CE]',
        text: 'text-[#314431]',
        border: 'border-[#789575]/70',
        dot: 'bg-[#789575]',
      };
    case 'failed':
    case 'unhealthy':
    case 'unavailable':
      return {
        bg: 'bg-[#EDD0CB]',
        text: 'text-[#7A2922]',
        border: 'border-[#C9857D]',
        dot: 'bg-[#A8382F]',
      };
    case 'degraded':
    case 'not_configured':
    case 'cancelled':
    default:
      return {
        bg: 'bg-[#EDE2BF]',
        text: 'text-[#664A15]',
        border: 'border-[#C4AC6E]',
        dot: 'bg-[#9E7823]',
      };
  }
}
