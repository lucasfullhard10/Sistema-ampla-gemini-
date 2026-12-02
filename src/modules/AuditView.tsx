import React, { useMemo, useState } from 'react';
import { useApp } from '../context/AppContext';
import {
  EmptyState,
  PageHeader,
  PaginationBar,
  SearchInput,
  StatusTag,
} from '../components/ui/CommonUI';
import { AuditActionType } from '../types/models';
import { formatDateTimeBR } from '../utils/formatters';

const ACTION_TYPES: AuditActionType[] = [
  'CADASTRO',
  'EDICAO',
  'EXCLUSAO',
  'STATUS',
  'ENCERRAMENTO',
  'IMPORTACAO',
  'BACKUP',
  'RESTAURACAO',
];

const PAGE_SIZE = 20;

export const AuditView: React.FC = () => {
  const { snapshot } = useApp();

  const [search, setSearch] = useState('');
  const [filterAction, setFilterAction] = useState('ALL');
  const [filterModule, setFilterModule] = useState('ALL');
  const [page, setPage] = useState(1);

  const modules = useMemo(
    () => Array.from(new Set(snapshot.auditLogs.map((l) => l.module))).sort(),
    [snapshot.auditLogs]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return snapshot.auditLogs.filter((l) => {
      if (filterAction !== 'ALL' && l.actionType !== filterAction) return false;
      if (filterModule !== 'ALL' && l.module !== filterModule) return false;
      if (!q) return true;
      return (
        l.entityLabel.toLowerCase().includes(q) ||
        l.description.toLowerCase().includes(q) ||
        l.module.toLowerCase().includes(q)
      );
    });
  }, [snapshot.auditLogs, filterAction, filterModule, search]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const paginated = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Histórico e Auditoria Operacional"
        subtitle="Registro cronológico de cadastros, edições, exclusões, DTs, manutenções, inspeções e backups"
      />

      <div className="bg-white border border-slate-200 rounded-lg p-3 flex flex-wrap items-center gap-3">
        <SearchInput
          value={search}
          onChange={(v) => {
            setSearch(v);
            setPage(1);
          }}
          placeholder="Pesquisar por descrição, placa, DT ou módulo..."
        />
        <select
          value={filterModule}
          onChange={(e) => {
            setFilterModule(e.target.value);
            setPage(1);
          }}
          className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
        >
          <option value="ALL">Todos os módulos</option>
          {modules.map((m) => (
            <option key={m} value={m}>
              {m}
            </option>
          ))}
        </select>
        <select
          value={filterAction}
          onChange={(e) => {
            setFilterAction(e.target.value);
            setPage(1);
          }}
          className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
        >
          <option value="ALL">Todas as ações</option>
          {ACTION_TYPES.map((a) => (
            <option key={a} value={a}>
              {a}
            </option>
          ))}
        </select>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title="Nenhuma movimentação registrada"
          description="Todas as ações operacionais realizadas no sistema ficam registradas aqui com data e hora."
        />
      ) : (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">Data / Hora</th>
                  <th className="py-3 px-4">Tipo de Ação</th>
                  <th className="py-3 px-4">Módulo</th>
                  <th className="py-3 px-4">Referência</th>
                  <th className="py-3 px-4">Descrição</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {paginated.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50/80 text-xs">
                    <td className="py-2.5 px-4 font-mono tabular-nums text-slate-600 whitespace-nowrap">
                      {formatDateTimeBR(log.timestamp)}
                    </td>
                    <td className="py-2.5 px-4">
                      <StatusTag status={log.actionType} />
                    </td>
                    <td className="py-2.5 px-4 font-medium text-slate-800 whitespace-nowrap">
                      {log.module}
                    </td>
                    <td className="py-2.5 px-4 font-mono font-semibold text-slate-900 whitespace-nowrap">
                      {log.entityLabel}
                    </td>
                    <td className="py-2.5 px-4 text-slate-700">{log.description}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <PaginationBar
            page={page}
            totalPages={totalPages}
            totalItems={filtered.length}
            onPageChange={setPage}
          />
        </div>
      )}
    </div>
  );
};
