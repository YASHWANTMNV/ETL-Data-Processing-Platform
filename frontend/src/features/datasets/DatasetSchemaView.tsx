import React from 'react';
import { SchemaDefinition } from '../../types';
import { DataTable, Column } from '../../components/tables/DataTable';

interface DatasetSchemaViewProps {
  schema?: SchemaDefinition | null;
  detectedDelimiter?: string;
  detectedEncoding?: string;
}

interface ColumnRow {
  index: number;
  name: string;
  dataType: string;
  nullable: boolean;
}

export const DatasetSchemaView: React.FC<DatasetSchemaViewProps> = ({
  schema,
  detectedDelimiter = ',',
  detectedEncoding = 'utf-8',
}) => {
  if (!schema || !schema.columns || schema.columns.length === 0) {
    return (
      <div className="p-6 text-center text-xs text-slate-400 bg-slate-900/50 rounded-xl border border-slate-800">
        Inferred schema details not available yet. Trigger an ETL pipeline run to profile column types.
      </div>
    );
  }

  const columnsData: ColumnRow[] = schema.columns.map((c, idx) => ({
    index: idx + 1,
    name: c.name,
    dataType: c.data_type,
    nullable: c.nullable,
  }));

  const tableColumns: Column<ColumnRow>[] = [
    {
      header: '#',
      accessor: (row) => <span className="font-mono text-slate-400">{row.index}</span>,
      className: 'w-12',
    },
    {
      header: 'Column Identifier',
      accessor: (row) => (
        <span className="font-mono font-medium text-slate-200">{row.name}</span>
      ),
    },
    {
      header: 'Inferred Data Type',
      accessor: (row) => (
        <span className="px-2 py-0.5 rounded text-[11px] font-mono bg-indigo-950/60 text-indigo-300 border border-indigo-800/40">
          {row.dataType}
        </span>
      ),
    },
    {
      header: 'Nullable',
      accessor: (row) => (
        <span className={`text-[11px] font-mono ${row.nullable ? 'text-slate-400' : 'text-amber-400'}`}>
          {row.nullable ? 'YES' : 'NO'}
        </span>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-4 text-xs font-mono text-slate-400 bg-slate-900/80 px-4 py-2.5 rounded-lg border border-slate-800">
        <div>
          <span className="text-slate-400">Total Columns:</span>{' '}
          <span className="text-slate-200 font-semibold">{schema.columns.length}</span>
        </div>
        <div>&bull;</div>
        <div>
          <span className="text-slate-400">Delimiter:</span>{' '}
          <span className="text-slate-200 font-semibold">{detectedDelimiter === '\t' ? 'TAB' : detectedDelimiter}</span>
        </div>
        <div>&bull;</div>
        <div>
          <span className="text-slate-400">Encoding:</span>{' '}
          <span className="text-slate-200 font-semibold">{detectedEncoding.toUpperCase()}</span>
        </div>
      </div>

      <DataTable
        columns={tableColumns}
        data={columnsData}
        keyExtractor={(row) => `col-${row.index}`}
      />
    </div>
  );
};
