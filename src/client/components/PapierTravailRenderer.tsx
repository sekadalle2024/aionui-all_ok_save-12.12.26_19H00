import React, { useEffect } from 'react';
import type { PapierTravailData } from '../services/claraPapierTravailService';
import TableToolbarWrapper from './TableToolbarWrapper';

interface PapierTravailRendererProps {
  data: PapierTravailData;
  messageId: string;
  onSaveTableChanges?: (messageId: string) => void;
  embedded?: boolean;
}

const KeyValueTable: React.FC<{ entries: Record<string, unknown> | undefined }> = ({ entries }) => {
  if (!entries || Object.keys(entries).length === 0) return null;
  return (
    <TableToolbarWrapper>
      <table className='min-w-full'>
        <thead>
          <tr>
            <th>Rubrique</th>
            <th>Description</th>
          </tr>
        </thead>
        <tbody>
          {Object.entries(entries).map(([key, val]) => (
            <tr key={key}>
              <td>
                <strong>{key}</strong>
              </td>
              <td>{String(val ?? '-')}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </TableToolbarWrapper>
  );
};

const GenericArrayTable: React.FC<{ rows: Array<Record<string, unknown>> }> = ({ rows }) => {
  if (!rows || rows.length === 0) return null;
  const headers = Object.keys(rows[0] || {});
  if (headers.length === 0) return null;
  return (
    <TableToolbarWrapper>
      <table className='min-w-full'>
        <thead>
          <tr>
            {headers.map((h) => (
              <th key={h}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, rIdx) => (
            <tr key={rIdx}>
              {headers.map((h) => (
                <td key={h}>{String(row?.[h] ?? '')}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </TableToolbarWrapper>
  );
};

const PapierTravailRenderer: React.FC<PapierTravailRendererProps> = ({ data, messageId, onSaveTableChanges, embedded = false }) => {
  useEffect(() => {
    const timer = window.setTimeout(() => {
      window.dispatchEvent(
        new CustomEvent('papierTravailRendered', {
          detail: {
            messageId,
            reference: data.reference,
            natureDeTest: data.natureDeTest,
            timestamp: Date.now(),
          },
        })
      );
    }, 60);
    return () => window.clearTimeout(timer);
  }, [data, messageId]);

  const testHeaders = data.testSection?.headers || [];
  const testRows = data.testSection?.rows || [];

  return (
    <div data-eaudit-message-id={messageId} data-message-id={messageId} className={`message-item prose prose-sm sm:prose-base dark:prose-invert max-w-none break-words papier-travail-container ${embedded ? '' : 'rounded-xl border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] shadow-sm p-3 sm:p-4'}`}>
      {(data.schemaFormula || (data.crossRefsHorizontale && data.crossRefsHorizontale.list.length > 0)) && <div data-claraverse-pt-meta='true' data-schema-formula={data.schemaFormula || undefined} data-cross-refs={data.crossRefsHorizontale ? JSON.stringify(data.crossRefsHorizontale) : undefined} style={{ display: 'none' }} />}

      <KeyValueTable entries={data.signature} />
      <KeyValueTable entries={data.missionInfo} />

      {data.objectives && (
        <TableToolbarWrapper>
          <table className='min-w-full'>
            <thead>
              <tr>
                <th>OBJECTIFS</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>{data.objectives}</td>
              </tr>
            </tbody>
          </table>
        </TableToolbarWrapper>
      )}

      <GenericArrayTable rows={data.tasks} />

      {testHeaders.length > 0 && (
        <TableToolbarWrapper onTableModified={() => onSaveTableChanges?.(messageId)}>
          <table id={`main-test-table-${messageId}`} className='min-w-full modelised-table'>
            <thead>
              <tr>
                {testHeaders.map((h) => (
                  <th key={h}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {testRows.map((row, i) => (
                <tr key={i}>
                  {testHeaders.map((h) => (
                    <td key={h}>{String(row?.[h] ?? '')}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </TableToolbarWrapper>
      )}

      <GenericArrayTable rows={data.crossRefs} />
      <GenericArrayTable rows={data.legends} />

      {data.managerReview && data.managerReview.length > 0 && (
        <TableToolbarWrapper>
          <table className='min-w-full'>
            <thead>
              <tr>
                <th>no</th>
                <th>Point de revue</th>
                <th>Statut</th>
                <th>Preparer</th>
                <th>Superviseur</th>
              </tr>
            </thead>
            <tbody>
              {data.managerReview.map((pt, idx) => (
                <tr key={idx}>
                  <td>{pt.num}</td>
                  <td>{pt.titre}</td>
                  <td>{pt.statut}</td>
                  <td>{pt.prep}</td>
                  <td>{pt.rev}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableToolbarWrapper>
      )}
    </div>
  );
};

export default PapierTravailRenderer;
