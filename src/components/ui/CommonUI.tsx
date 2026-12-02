import React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Info,
  Search,
  Wrench,
  X,
  XCircle,
} from 'lucide-react';

export const StatusTag: React.FC<{ status: string }> = ({ status }) => {
  const upper = status.toUpperCase();

  let tone = 'text-slate-700 bg-slate-100';
  let Icon = Info;

  if (
    upper.includes('DISPONÍVEL') ||
    upper === 'ATIVO' ||
    upper === 'FINALIZADA' ||
    upper === 'CONCLUÍDA' ||
    upper === 'APROVADO' ||
    upper === 'APROVADA' ||
    upper === 'RESOLVIDA' ||
    upper === 'LIBERADO' ||
    upper === 'CONFORME' ||
    upper === 'EM DIA'
  ) {
    tone = 'text-emerald-800 bg-emerald-50';
    Icon = CheckCircle2;
  } else if (
    upper.includes('INDISPONÍVEL') ||
    upper.includes('REPROVADO') ||
    upper.includes('BLOQUEIO') ||
    upper.includes('CANCELADA') ||
    upper === 'NÃO RESOLVIDA' ||
    upper === 'NÃO CONFORME' ||
    upper === 'VENCIDO' ||
    upper === 'VENCIDA' ||
    upper === 'CRÍTICO'
  ) {
    tone = 'text-red-800 bg-red-50';
    Icon = XCircle;
  } else if (
    upper.includes('MANUTENÇÃO') ||
    upper.includes('TRATATIVA') ||
    upper.includes('ANDAMENTO') ||
    upper.includes('AGUARDANDO') ||
    upper.includes('PENDENTE') ||
    upper.includes('RESSALVAS') ||
    upper.includes('BACKLOG') ||
    upper.includes('PROCESSO') ||
    upper.includes('PESQUISA') ||
    upper.includes('ENVIANDO') ||
    upper.includes('ALERTA') ||
    upper.includes('DIAS')
  ) {
    tone = 'text-amber-800 bg-amber-50';
    Icon = upper.includes('MANUTENÇÃO') ? Wrench : AlertTriangle;
  } else if (upper === 'EM OPERAÇÃO' || upper === 'EM ROTA' || upper === 'ABERTA') {
    tone = 'text-slate-900 bg-slate-200/80';
    Icon = Clock;
  }

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-xs font-medium whitespace-nowrap ${tone}`}
    >
      <Icon className="w-3.5 h-3.5 shrink-0" />
      <span>{status}</span>
    </span>
  );
};

export const PageHeader: React.FC<{
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
}> = ({ title, subtitle, actions }) => (
  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-5 border-b border-slate-200">
    <div>
      <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">{title}</h1>
      {subtitle && <p className="mt-1 text-sm text-slate-600">{subtitle}</p>}
    </div>
    {actions && <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>}
  </div>
);

export const KpiCard: React.FC<{
  label: string;
  value: string | number;
  detail?: string;
  accent?: 'neutral' | 'green' | 'amber' | 'red' | 'dark';
  onClick?: () => void;
}> = ({ label, value, detail, accent = 'neutral', onClick }) => {
  const valueColor =
    accent === 'green'
      ? 'text-emerald-700'
      : accent === 'amber'
      ? 'text-amber-700'
      : accent === 'red'
      ? 'text-red-700'
      : 'text-slate-900';

  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      className={`text-left bg-white border border-slate-200 rounded-lg p-4 transition-colors ${
        onClick ? 'hover:border-emerald-600 cursor-pointer' : ''
      }`}
    >
      <div className="text-xs font-medium text-slate-500 truncate">{label}</div>
      <div className={`mt-1.5 text-2xl font-bold tabular-nums tracking-tight ${valueColor}`}>
        {value}
      </div>
      {detail && <div className="mt-1 text-xs text-slate-500 truncate">{detail}</div>}
    </Tag>
  );
};

export const SearchInput: React.FC<{
  value: string;
  onChange: (val: string) => void;
  placeholder?: string;
}> = ({ value, onChange, placeholder = 'Pesquisar...' }) => (
  <div className="relative flex-1 min-w-[200px]">
    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
    <input
      type="text"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      className="w-full pl-9 pr-8 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
    />
    {value && (
      <button
        type="button"
        onClick={() => onChange('')}
        aria-label="Limpar busca"
        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
      >
        <X className="w-3.5 h-3.5" />
      </button>
    )}
  </div>
);

export const Modal: React.FC<{
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  maxWidthClass?: string;
  children: React.ReactNode;
}> = ({ open, onClose, title, subtitle, maxWidthClass = 'max-w-3xl', children }) => {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/60 p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
    >
      <div
        className={`w-full ${maxWidthClass} bg-white rounded-xl border border-slate-200 shadow-2xl my-auto max-h-[92vh] flex flex-col`}
      >
        <div className="flex items-start justify-between gap-4 px-6 py-4 border-b border-slate-200 shrink-0">
          <div>
            <h2 className="text-lg font-bold text-slate-900">{title}</h2>
            {subtitle && <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar janela"
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="p-6 overflow-y-auto flex-1">{children}</div>
      </div>
    </div>
  );
};

export const EmptyState: React.FC<{
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}> = ({ title, description, actionLabel, onAction }) => (
  <div className="bg-white border border-slate-200 rounded-lg p-10 text-center">
    <h3 className="text-base font-semibold text-slate-900">{title}</h3>
    <p className="mt-1.5 text-sm text-slate-600 max-w-md mx-auto">{description}</p>
    {actionLabel && onAction && (
      <button
        type="button"
        onClick={onAction}
        className="mt-4 inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors"
      >
        {actionLabel}
      </button>
    )}
  </div>
);

export const PaginationBar: React.FC<{
  page: number;
  totalPages: number;
  totalItems: number;
  onPageChange: (p: number) => void;
}> = ({ page, totalPages, totalItems, onPageChange }) => {
  if (totalPages <= 1) return null;
  return (
    <div className="flex items-center justify-between px-4 py-3 border-t border-slate-200 bg-slate-50/70 text-xs text-slate-600">
      <span className="tabular-nums">
        Total de {totalItems} registro(s) · Página {page} de {totalPages}
      </span>
      <div className="flex items-center gap-1">
        <button
          type="button"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-slate-300 bg-white text-slate-700 disabled:opacity-40 hover:bg-slate-100"
        >
          <ChevronLeft className="w-3.5 h-3.5" />
          Anterior
        </button>
        <button
          type="button"
          disabled={page >= totalPages}
          onClick={() => onPageChange(page + 1)}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-slate-300 bg-white text-slate-700 disabled:opacity-40 hover:bg-slate-100"
        >
          Próxima
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};
