import { FileCode, FileText, FileType } from 'lucide-react';

const FORMATS = [
  { format: 'pdf', label: 'PDF', hint: 'For printing or sending', Icon: FileText },
  { format: 'md', label: 'Markdown', hint: 'Keeps headings, lists and links', Icon: FileCode },
  { format: 'txt', label: 'Plain Text', hint: 'Just the words', Icon: FileType },
];

// The export button's menu: download the note as a PDF, Markdown or text file.
export default function ExportMenu({ onExport, onClose }) {
  return (
    <div className="media-menu" role="menu" aria-label="Export">
      {FORMATS.map(({ format, label, hint, Icon }) => (
        <button
          key={format}
          type="button"
          role="menuitem"
          className="menu-item plain"
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => {
            onClose();
            onExport(format);
          }}
        >
          <Icon className="menu-icon" aria-hidden="true" />
          <span className="menu-label-stack">
            {label}
            <span className="menu-hint">{hint}</span>
          </span>
        </button>
      ))}
    </div>
  );
}
