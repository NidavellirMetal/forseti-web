import type { ReactNode } from "react";

/** One column. `cell` returns null when the row has no value. */
export interface Column<Row> {
  readonly id: string;
  readonly header: string;
  readonly cell: (row: Row) => ReactNode;
}

/**
 * Data table that turns each row into a block on a narrow screen.
 * The roles are explicit, because a browser drops table semantics once CSS changes `display`.
 */
export function DataTable<Row>({
  label,
  columns,
  rows,
  rowKey,
  rowTestId,
  "data-testid": testId,
}: {
  readonly label: string;
  readonly columns: readonly Column<Row>[];
  readonly rows: readonly Row[];
  readonly rowKey: (row: Row, index: number) => string | number;
  readonly rowTestId?: (row: Row) => string;
  readonly "data-testid"?: string;
}): ReactNode {
  return (
    <table className="data-table" role="table" aria-label={label} data-testid={testId}>
      <thead role="rowgroup">
        <tr role="row">
          {columns.map((column) => (
            <th key={column.id} role="columnheader" scope="col">
              {column.header}
            </th>
          ))}
        </tr>
      </thead>
      <tbody role="rowgroup">
        {rows.map((row, index) => (
          <tr key={rowKey(row, index)} role="row" data-testid={rowTestId?.(row)}>
            {columns.map((column) => (
              <td key={column.id} role="cell" data-label={column.header}>
                {column.cell(row)}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
