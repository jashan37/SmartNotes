// Row and column actions, shown when the table button is pressed inside a table.
const ACTIONS = [
  [
    { label: 'Add Row Above', run: (c) => c.addRowBefore() },
    { label: 'Add Row Below', run: (c) => c.addRowAfter() },
    { label: 'Add Column Before', run: (c) => c.addColumnBefore() },
    { label: 'Add Column After', run: (c) => c.addColumnAfter() },
  ],
  [
    { label: 'Delete Row', run: (c) => c.deleteRow() },
    { label: 'Delete Column', run: (c) => c.deleteColumn() },
  ],
  [{ label: 'Delete Table', run: (c) => c.deleteTable(), destructive: true }],
];

export default function TableMenu({ editor, onClose }) {
  const runAction = (action) => {
    action.run(editor.chain().focus()).run();
    onClose();
  };

  return (
    <div className="table-menu" role="menu" aria-label="Table">
      {ACTIONS.map((group) => (
        <div className="menu-section" key={group[0].label}>
          {group.map((action) => (
            <button
              key={action.label}
              type="button"
              role="menuitem"
              className={`menu-item plain${action.destructive ? ' destructive' : ''}`}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => runAction(action)}
            >
              {action.label}
            </button>
          ))}
        </div>
      ))}
    </div>
  );
}
