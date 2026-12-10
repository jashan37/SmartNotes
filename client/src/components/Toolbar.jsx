import { useEditorState } from '@tiptap/react';
import { ChevronLeft, Copy, Download, ImagePlus, Info, Link, Mic, Pin, PinOff, Search, Share, Sparkles, SquarePen, Table, Trash } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { applyStyle, insertTable } from '../editor/formatting.js';
import ExportMenu from './ExportMenu.jsx';
import FormatMenu from './FormatMenu.jsx';
import { ChecklistIcon } from './icons.jsx';
import LinkPopover from './LinkPopover.jsx';
import MediaMenu from './MediaMenu.jsx';
import NoteInfoMenu from './NoteInfoMenu.jsx';
import Popover from './Popover.jsx';
import TableMenu from './TableMenu.jsx';
import ToolbarButton from './ToolbarButton.jsx';

// `locked` is true while the AI is editing the note: everything that changes the note is disabled.
export default function Toolbar({
  editor,
  note,
  onNewNote,
  onDuplicate,
  onDelete,
  onTogglePin,
  pinned,
  onShare,
  onExport,
  onBack,
  busy,
  locked,
  aiOpen,
  onToggleAi,
  findOpen,
  onToggleFind,
  onAddPhoto,
  onScanHandwriting,
  dictation,
}) {
  const [openPanel, setOpenPanel] = useState(null); // 'format' | 'table' | 'link' | 'media' | 'export' | 'info' | null
  const formatRef = useRef(null);
  const tableRef = useRef(null);
  const linkRef = useRef(null);
  const mediaRef = useRef(null);
  const exportRef = useRef(null);
  const infoRef = useRef(null);

  const state = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      inChecklist: e.isActive('taskList'),
      inTable: e.isActive('table'),
      inLink: e.isActive('link'),
    }),
  });

  const closePanel = useCallback(
    (options) => {
      setOpenPanel(null);
      if (options?.restoreFocus) editor.commands.focus();
    },
    [editor],
  );

  const togglePanel = (panel) => setOpenPanel((current) => (current === panel ? null : panel));

  // Cmd/Ctrl+K opens the link panel, as in Apple Notes.
  useEffect(() => {
    const onKeyDown = (event) => {
      if ((event.metaKey || event.ctrlKey) && !event.shiftKey && event.key.toLowerCase() === 'k' && editor.isEditable) {
        event.preventDefault();
        setOpenPanel('link');
      }
    };
    const dom = editor.view.dom;
    dom.addEventListener('keydown', onKeyDown);
    return () => dom.removeEventListener('keydown', onKeyDown);
  }, [editor]);

  const handleTable = () => {
    if (state.inTable) togglePanel('table');
    else insertTable(editor);
  };

  return (
    <header className="toolbar">
      <div className="toolbar-group">
        {onBack && (
          <ToolbarButton label="Notes" onClick={onBack} className="tb-btn back-btn">
            <ChevronLeft />
            <span>Notes</span>
          </ToolbarButton>
        )}
        <ToolbarButton label="Delete Note" onClick={onDelete} disabled={busy || locked}>
          <Trash />
        </ToolbarButton>
        <ToolbarButton
          label={pinned ? 'Unpin Note' : 'Pin Note'}
          active={pinned}
          onClick={onTogglePin}
          disabled={busy || locked}
          className="tb-btn hide-when-narrow"
        >
          {pinned ? <PinOff /> : <Pin />}
        </ToolbarButton>
      </div>

      <div className="toolbar-group">
        <ToolbarButton label="New Note" onClick={onNewNote} disabled={busy || locked} className="tb-btn hide-when-narrow">
          <SquarePen />
        </ToolbarButton>

        <ToolbarButton label="Duplicate Note" onClick={onDuplicate} disabled={busy || locked} className="tb-btn hide-when-narrow">
          <Copy />
        </ToolbarButton>

        <span className="popover-anchor" ref={formatRef}>
          <ToolbarButton
            label="Format"
            aria-haspopup="dialog"
            aria-expanded={openPanel === 'format'}
            onClick={() => togglePanel('format')}
            disabled={locked}
          >
            <span className="tb-aa">Aa</span>
          </ToolbarButton>
          <Popover open={openPanel === 'format'} onClose={closePanel} anchorRef={formatRef} label="Format">
            <FormatMenu editor={editor} onClose={closePanel} />
          </Popover>
        </span>

        <ToolbarButton
          label="Checklist"
          keys="Shift+Mod+L"
          active={state.inChecklist}
          onClick={() => applyStyle(editor, 'checklist')}
          disabled={locked}
        >
          <ChecklistIcon />
        </ToolbarButton>

        <span className="popover-anchor hide-when-narrow" ref={tableRef}>
          <ToolbarButton
            label={state.inTable ? 'Table Options' : 'Insert Table'}
            keys={state.inTable ? undefined : 'Alt+Mod+T'}
            aria-expanded={state.inTable ? openPanel === 'table' : undefined}
            active={state.inTable}
            onClick={handleTable}
            disabled={locked}
          >
            <Table />
          </ToolbarButton>
          <Popover open={openPanel === 'table'} onClose={closePanel} anchorRef={tableRef} label="Table">
            <TableMenu editor={editor} onClose={closePanel} />
          </Popover>
        </span>

        <span className="popover-anchor hide-when-narrow" ref={linkRef}>
          <ToolbarButton
            label={state.inLink ? 'Edit Link' : 'Add Link'}
            keys="Mod+K"
            aria-expanded={openPanel === 'link'}
            active={state.inLink}
            onClick={() => togglePanel('link')}
            disabled={locked}
          >
            <Link />
          </ToolbarButton>
          <Popover open={openPanel === 'link'} onClose={closePanel} anchorRef={linkRef} label="Link">
            <LinkPopover editor={editor} onClose={closePanel} />
          </Popover>
        </span>

        <span className="popover-anchor" ref={mediaRef}>
          <ToolbarButton
            label="Photos"
            aria-haspopup="menu"
            aria-expanded={openPanel === 'media'}
            onClick={() => togglePanel('media')}
            disabled={locked}
          >
            <ImagePlus />
          </ToolbarButton>
          <Popover open={openPanel === 'media'} onClose={closePanel} anchorRef={mediaRef} label="Photos">
            <MediaMenu onChoosePhoto={onAddPhoto} onScan={onScanHandwriting} onClose={closePanel} />
          </Popover>
        </span>

        <ToolbarButton
          label={dictation.listening ? 'Stop Dictation' : 'Dictate'}
          active={dictation.listening}
          className="tb-btn mic-btn"
          onClick={dictation.listening ? dictation.stop : dictation.start}
          disabled={locked || dictation.transcribing}
        >
          <Mic />
        </ToolbarButton>

        <span className="popover-anchor" ref={exportRef}>
          <ToolbarButton
            label="Export"
            aria-haspopup="menu"
            aria-expanded={openPanel === 'export'}
            onClick={() => togglePanel('export')}
            disabled={busy}
          >
            <Download />
          </ToolbarButton>
          <Popover open={openPanel === 'export'} onClose={closePanel} anchorRef={exportRef} label="Export">
            <ExportMenu onExport={onExport} onClose={closePanel} />
          </Popover>
        </span>

        <ToolbarButton label="Share a Copy" onClick={onShare} disabled={busy}>
          <Share />
        </ToolbarButton>

        <ToolbarButton label="Find in Note" keys="Mod+F" active={findOpen} onClick={onToggleFind} className="tb-btn hide-when-narrow">
          <Search />
        </ToolbarButton>

        <span className="popover-anchor hide-when-narrow" ref={infoRef}>
          <ToolbarButton
            label="Note Info"
            aria-haspopup="dialog"
            aria-expanded={openPanel === 'info'}
            onClick={() => togglePanel('info')}
          >
            <Info />
          </ToolbarButton>
          <Popover open={openPanel === 'info'} onClose={closePanel} anchorRef={infoRef} label="Note Info">
            <NoteInfoMenu editor={editor} note={note} />
          </Popover>
        </span>

        <span className="toolbar-divider" aria-hidden="true" />

        <ToolbarButton label={aiOpen ? 'Hide AI' : 'Ask AI'} active={aiOpen} onClick={onToggleAi} className="tb-btn ai-toggle">
          <Sparkles />
        </ToolbarButton>
      </div>
    </header>
  );
}
