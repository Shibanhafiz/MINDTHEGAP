import type { PropsWithChildren } from 'react';

interface TableProps extends PropsWithChildren {
  className?: string;
}

export const Table = ({ children, className }: TableProps) => (
  <div className="overflow-x-auto mtg-card">
    <table className={`mtg-table w-full ${className ?? ''}`}>
      {children}
    </table>
  </div>
);

Table.displayName = 'Table';

interface TableHeaderProps extends PropsWithChildren {
  className?: string;
}

export const TableHeader = ({ children, className }: TableHeaderProps) => (
  <thead className={className ?? ''}>{children}</thead>
);

TableHeader.displayName = 'TableHeader';

interface TableBodyProps extends PropsWithChildren {
  className?: string;
}

export const TableBody = ({ children, className }: TableBodyProps) => (
  <tbody className={className ?? ''}>{children}</tbody>
);

TableBody.displayName = 'TableBody';

interface TableRowProps extends PropsWithChildren {
  className?: string;
}

export const TableRow = ({ children, className }: TableRowProps) => (
  <tr className={className ?? ''}>{children}</tr>
);

TableRow.displayName = 'TableRow';

interface TableHeadProps extends PropsWithChildren {
  className?: string;
}

export const TableHead = ({ children, className }: TableHeadProps) => (
  <th scope="col" className={className ?? ''}>{children}</th>
);

TableHead.displayName = 'TableHead';

interface TableCellProps extends PropsWithChildren {
  className?: string;
}

export const TableCell = ({ children, className }: TableCellProps) => (
  <td className={className ?? ''}>{children}</td>
);

TableCell.displayName = 'TableCell';
