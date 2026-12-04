import { useEffect, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { cn } from '../lib/utils'
import { IconClose } from './icons'

export function Button({
  variant = 'ghost',
  size,
  className,
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'ghost' | 'quiet'; size?: 'sm' }) {
  return (
    <button
      className={cn(
        'btn',
        variant === 'primary' && 'btn-primary',
        variant === 'ghost' && 'btn-ghost',
        variant === 'quiet' && 'btn-quiet',
        size === 'sm' && 'btn-sm',
        className,
      )}
      {...rest}
    >
      {children}
    </button>
  )
}

export function Toast({ message }: { message: string }) {
  if (!message) return null
  return (
    <div
      role="status"
      aria-live="polite"
      className="fade-in fixed bottom-6 right-6 z-50 max-w-[360px] rounded-[8px] border border-line bg-surface px-4 py-2.5 text-meta text-accent shadow-[0_12px_32px_-12px_rgba(0,0,0,0.35)]"
    >
      {message}
    </div>
  )
}

export function PageHeader({
  title,
  subtitle,
  actions,
}: {
  title: string
  subtitle?: ReactNode
  actions?: ReactNode
}) {
  return (
    <header className="mb-6 flex items-end justify-between gap-4">
      <div>
        <h1 className="display text-display font-semibold tracking-[-0.01em] text-ink">{title}</h1>
        {subtitle && <p className="mt-2 text-meta leading-5 text-ink-3">{subtitle}</p>}
      </div>
      {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
    </header>
  )
}

export function Segmented<T extends string>({
  options,
  value,
  onChange,
  size = 'md',
}: {
  options: Array<{ value: T; label: string; color?: string }>
  value: T
  onChange: (next: T) => void
  size?: 'sm' | 'md'
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      {options.map((option) => {
        const active = value === option.value
        /* 带 color 的选项（记录类型）用语义色做选中态：
           13% 底 + 42% 描边 + 本色文字，一眼能看出「选了哪个」，
           同时不借品牌红——红只留给真正的主按钮。 */
        const tinted = active && option.color
        return (
          <button
            key={option.value}
            type="button"
            onClick={() => onChange(option.value)}
            aria-pressed={active}
            style={
              tinted
                ? {
                    background: `color-mix(in srgb, ${option.color} 13%, transparent)`,
                    borderColor: `color-mix(in srgb, ${option.color} 42%, transparent)`,
                    color: option.color as string,
                  }
                : undefined
            }
            className={cn(
              'rounded-full border transition-colors',
              size === 'sm' ? 'h-6 px-3 text-meta' : 'h-7 px-3 text-meta',
              // 选中态不用品牌红：筛选器表达的是「当前条件」而不是「重要动作」，
              // 一屏里三组筛选各挂一块红，品牌色就贬值了
              active
                ? tinted
                  ? 'font-medium'
                  : 'border-line-strong bg-surface font-semibold text-ink'
                : 'border-line text-ink-3 hover:border-line-strong hover:bg-subtle hover:text-ink',
            )}
          >
            {option.label}
          </button>
        )
      })}
    </div>
  )
}

export function Modal({
  open,
  title,
  onClose,
  children,
  footer,
  width = 520,
}: {
  open: boolean
  title: string
  onClose: () => void
  children: ReactNode
  footer?: ReactNode
  width?: number
}) {
  useEffect(() => {
    if (!open) return
    const handler = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [open, onClose])

  if (!open) return null

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-6">
      <div className="absolute inset-0 bg-black/35 backdrop-blur-[2px]" onClick={onClose} />
      <div
        className="fade-in relative w-full rounded-[10px] border border-line bg-surface p-6 shadow-[0_18px_50px_-18px_rgba(0,0,0,0.45)]"
        style={{ maxWidth: width }}
      >
        <div className="mb-5 flex items-center justify-between">
          <h2 className="text-heading font-semibold text-ink">{title}</h2>
          <button className="btn btn-quiet -mr-2" onClick={onClose} aria-label="关闭">
            <IconClose size={16} />
          </button>
        </div>
        {children}
        {footer && <div className="mt-6 flex justify-end gap-2">{footer}</div>}
      </div>
    </div>
  )
}

export function EmptyState({
  title,
  hint,
  action,
  icon,
  compact = false,
}: {
  title: string
  hint?: string
  action?: ReactNode
  icon?: ReactNode
  compact?: boolean
}) {
  if (compact) {
    return (
      <div className="flex items-center justify-between gap-3 rounded-[10px] border border-dashed border-line bg-surface/60 px-4 py-3">
        <div className="flex min-w-0 items-center gap-3">
          {icon && <span className="shrink-0 text-ink-3/70">{icon}</span>}
          <div className="min-w-0">
            <p className="text-body font-medium text-ink-2">{title}</p>
            {hint && <p className="mt-1 text-meta leading-4 text-ink-3">{hint}</p>}
          </div>
        </div>
        {action && <div className="shrink-0">{action}</div>}
      </div>
    )
  }

  return (
    <div className="flex flex-col items-center justify-center rounded-[10px] border border-dashed border-line px-6 py-14 text-center">
      {icon && <div className="mb-3 text-ink-3/60">{icon}</div>}
      <p className="text-body font-medium text-ink-2">{title}</p>
      {hint && <p className="mt-2 text-meta leading-5 text-ink-3">{hint}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}

export function Stat({
  label,
  value,
  hint,
  accent = false,
}: {
  label: string
  value: ReactNode
  hint?: string
  accent?: boolean
}) {
  return (
    <div className="rounded-[10px] border border-line bg-surface px-4 py-3">
      <div className="text-micro font-medium tracking-[0.04em] text-ink-3">{label}</div>
      <div className="mt-1 flex items-baseline gap-1">
        <span
          className={cn(
            'text-display font-semibold tracking-[-0.01em]',
            accent ? 'text-accent' : 'text-ink',
          )}
        >
          {value}
        </span>
        {hint && <span className="text-micro text-ink-3">{hint}</span>}
      </div>
    </div>
  )
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn('animate-pulse rounded-[6px] bg-subtle-strong', className)} />
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-2 flex items-baseline gap-2 text-meta font-medium text-ink-2">
        {label}
        {hint && <span className="text-micro font-normal text-ink-3">{hint}</span>}
      </span>
      {children}
    </label>
  )
}

export function Loading({ label = '加载中…' }: { label?: string }) {
  return <div className="py-16 text-center text-meta text-ink-3">{label}</div>
}
