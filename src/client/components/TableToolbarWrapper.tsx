import React from 'react';

interface TableToolbarWrapperProps {
  children: React.ReactNode;
  onTableModified?: () => void;
}

const TableToolbarWrapper: React.FC<TableToolbarWrapperProps> = ({ children, onTableModified: _onTableModified }) => {
  return (
    <div data-eaudit-table='true' className='my-3 first:mt-0 last:mb-0 overflow-x-auto rounded-[10px]'>
      {children}
    </div>
  );
};

export default TableToolbarWrapper;
